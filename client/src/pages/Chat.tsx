// 챗봇 화면 (리빈봇)
// - 로그인: 왼쪽에 대화 목록(최대 10개, 서버 저장), 사진 질문 가능
// - 비로그인: 대화 하나만(저장 안 함, 새로고침하면 사라짐), 사진 불가. 이전 대화는 화면이 history로 보낸다.
// - 🎤 녹음 → 서버 STT → 입력창에 글자 넣기 / 🔊 봇 답변 → 서버 TTS → 재생
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useAuth } from "../auth/AuthContext";
import { getPosition } from "../bins";
import { formatDistance } from "../format";
import { resizeImage, speechToText, textToSpeech } from "../chatApi";
import Icon from "../components/Icon";
import VoiceMeter from "../components/VoiceMeter";

const MESSAGE_MAX = 500; // 서버 chat.py와 같게
const HISTORY_MAX = 10; // 비로그인 사용자가 같이 보내는 이전 메시지 개수
const HISTORY_CONTENT_MAX = 2000;
const RECORD_MAX_MS = 30_000; // 녹음 최대 30초
const DEFAULT_PHOTO_QUESTION = "사진 속 물건은 어떻게 분리배출해?";
const EXAMPLES = ["페트병 라벨은 떼야 해?", "음료 캔은 어떻게 버려?", "근처 자판기 알려줘"];

// RAG 출처 하나 (서버 rag.py의 source_list). 예: 환경부 지침 2쪽 "라. 금속캔 / 기타캔류(부탄가스...)"
type Source = {
  source: string;
  page: string;
  item: string;
  detail: string;
};

// 챗봇이 자판기 함수로 찾은 자판기 (서버 chat.py의 tool_bins). 말풍선 아래 [지도에서 보기] 링크로 보여준다
type ChatBin = {
  id: number;
  name: string;
  address: string | null; // DB에 주소 칸이 있을 때만 값이 있음
  fill_level: number;
  distance_km: number | null; // 위치를 모르면 null
  hours: string; // 운영 시간 문구 (예: "평일 09:00~18:00")
  open_now: boolean; // 지금 운영 중인지
};

// 말풍선 아래 이동 버튼 (서버 chat.py의 make_links가 정함). 예: { label: "인증하러 가기", to: "/recycle" }
type ChatLink = {
  label: string;
  to: string;
};

type Message = {
  key: string;
  role: "user" | "assistant";
  content: string;
  image?: string; // 이번에 올린 사진 미리보기
  hasImage: boolean;
  dbId?: number; // 저장된 메시지 id (다시 연 대화의 사진을 서버에서 불러올 때 사용)
  sources?: Source[]; // 봇 답의 참고 자료 (방금 받은 답에만 있음. 저장하지 않아 다시 연 대화에는 없음)
  bins?: ChatBin[]; // 봇이 안내한 자판기 (방금 받은 답에만 있음. 저장하지 않음)
  links?: ChatLink[]; // 이동 버튼 (방금 받은 답에만 있음. 저장하지 않음)
};

type Conversation = {
  id: number;
  title: string;
  updated_at: string;
};

type PhotoInfo = {
  free_left: number;
  next_cost: number;
  today_count: number;
  daily_max: number;
};

type ChatResponse = {
  reply: string;
  conversation: Conversation | null;
  photo: PhotoInfo | null;
  sources: Source[];
  bins: ChatBin[];
  links: ChatLink[];
};

type ConversationDetail = Conversation & {
  messages: { id: number; role: "user" | "assistant"; content: string; has_image: boolean }[];
};

// 로그인·로그아웃하면 key가 바뀌어 화면 상태가 처음부터 다시 시작된다.
// Chat()은 직접 화면을 그리지 않고, 로그인 여부(loggedIn)만 ChatRoom에 넘겨준다.
//   loggedIn = true  → 왼쪽 대화 목록, 📷 버튼, 대화 DB 저장
//   loggedIn = false → 대화 하나만(화면 state에만 있음, 새로고침하면 사라짐), 사진 불가 (4단계)
// key: React는 key가 바뀌면 그 부분을 완전히 버리고 새로 만든다.
//   로그인하면 key가 "guest" → 사용자 id로 바뀌어 채팅 화면이 처음 상태로 돌아간다
//   (비로그인 대화가 로그인 뒤에 남거나, 로그아웃 뒤 앞사람 대화가 보이는 것을 막음)
export default function Chat() {
  const { user } = useAuth(); // 로그인했으면 사용자 정보, 아니면 null
  return <ChatRoom key={user?.id ?? "guest"} loggedIn={user !== null} />;
}

function ChatRoom({ loggedIn }: { loggedIn: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [input, setInput] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoInfo, setPhotoInfo] = useState<PhotoInfo | null>(null);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false); // 🎤 녹음 중인지 → 버튼이 ⏹로, 입력창 자리에 소리 막대 (6단계)
  const [micStream, setMicStream] = useState<MediaStream | null>(null); // 녹음 중인 마이크 소리 → VoiceMeter가 막대로 그림
  const [transcribing, setTranscribing] = useState(false); // 녹음을 글자로 바꾸는 중인지 → "글자로 바꾸는 중..." (6단계)
  const [playingKey, setPlayingKey] = useState<string | null>(null); // 🔊 지금 재생 중인 말풍선의 key (7단계)
  const [error, setError] = useState("");
  const [coords, setCoords] = useState<GeolocationCoordinates | null>(null);

  // useRef: 바뀌어도 화면을 다시 그리지 않고 "값만 기억"하는 상자. .current로 꺼내 쓴다
  //   (useState는 바뀌면 화면을 다시 그림 → 버튼 모양처럼 눈에 보이는 것에 사용)
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null); // 지금 녹음하고 있는 녹음기 (6단계)
  const audioRef = useRef<HTMLAudioElement | null>(null); // 지금 재생 중인 소리 (7단계)
  const keyRef = useRef(0);

  function nextKey() {
    keyRef.current += 1;
    return `local-${keyRef.current}`;
  }

  // 처음 열 때: 위치 요청, (로그인이면) 대화 목록·사진 현황 불러오기
  // useEffect: 화면이 나타난 "뒤에" 실행할 일. [loggedIn]이 바뀔 때만 다시 실행된다
  useEffect(() => {
    // 위치는 질문할 때마다 묻지 않고 화면을 열 때 한 번 받아 둔다 (매번 몇 초씩 기다리지 않게)
    // getPosition()이 위치를 받으면 그때(then) setCoords로 저장 → send()가 lat·lng로 서버에 보냄
    // → 서버의 function calling(get_nearby_bins)이 이 위치로 가까운 자판기를 찾는다 (2단계)
    getPosition().then(setCoords);
    // 비로그인이면 위치만 받고 끝. 대화 목록·사진 현황은 로그인 전용 API라 불러와도 401이므로 부르지 않는다
    if (!loggedIn) {
      return;
    }
    api<{ conversations: Conversation[] }>("/chat/conversations")
      .then((res) => setConversations(res.conversations))
      .catch(() => {});
    api<PhotoInfo>("/chat/photo-info")
      .then(setPhotoInfo)
      .catch(() => {});
  }, [loggedIn]);

  // 화면을 떠날 때 녹음·재생 멈추기
  // useEffect 안에서 return으로 돌려준 함수(정리 함수)는 "화면이 사라질 때" 실행된다
  // 이게 없으면 녹음·재생 도중 다른 메뉴로 가도 마이크가 켜져 있거나 소리가 계속 나온다
  useEffect(() => {
    return () => {
      recorderRef.current?.stop();
      audioRef.current?.pause();
    };
  }, []);

  // 새 메시지가 오면 맨 아래로 스크롤
  useEffect(() => {
    const list = listRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, sending]);

  function refreshConversations() {
    api<{ conversations: Conversation[] }>("/chat/conversations")
      .then((res) => setConversations(res.conversations))
      .catch(() => {});
  }

  function startNewChat() {
    setMessages([]);
    setConversationId(null);
    setError("");
  }

  async function openConversation(id: number) {
    setError("");
    try {
      const res = await api<ConversationDetail>(`/chat/conversations/${id}`);
      setConversationId(res.id);
      setMessages(
        res.messages.map((m) => ({
          key: `db-${m.id}`,
          role: m.role,
          content: m.content,
          hasImage: m.has_image,
          dbId: m.id,
        })),
      );
    } catch (err) {
      setError(errorMessage(err, "대화를 불러오지 못했어요."));
      refreshConversations();
    }
  }

  async function deleteConversation(id: number) {
    if (!window.confirm("이 대화를 삭제할까요?")) {
      return;
    }
    try {
      await api(`/chat/conversations/${id}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (id === conversationId) {
        startNewChat();
      }
    } catch (err) {
      setError(errorMessage(err, "대화를 삭제하지 못했어요."));
    }
  }

  // ===== 질문 보내기 (챗봇 기능의 시작점) =====
  // 흐름: 검사 → 내 말풍선 먼저 표시 → 서버(/api/chat)에 보내고 기다림 → 봇 말풍선 표시
  // 서버 쪽 이어지는 곳: Server/chat.py 의 chat() 함수
  // text: 보낼 글자 (입력창 내용 또는 예시 질문 버튼 글자)
  // async: 안에서 서버 답을 기다리는(await) 함수라는 표시
  async function send(text: string) {
    // [1] 앞뒤 공백 제거. "(글자도 사진도 없음) 또는 (이미 보내는 중)"이면 아무것도 안 하고 끝
    const message = text.trim();
    if ((!message && !photo) || sending) {
      return;
    }

    // [2] 내 말풍선 데이터 만들기
    // 사진은 아래에서 입력칸을 비우기 전에 따로 챙겨 둔다 (실패하면 되돌려 놓으려고)
    const image = photo;
    const userMessage: Message = {
      key: nextKey(), // 말풍선마다 다른 이름표. 실패 시 이 말풍선만 찾아서 지울 때 사용
      role: "user", // 내가 한 말 (봇의 말은 "assistant")
      content: message || DEFAULT_PHOTO_QUESTION, // || : 글자가 비었으면(사진만 보냄) 기본 질문을 표시
      image: image ?? undefined, // ?? : 사진이 없으면(null) undefined
      hasImage: image !== null,
    };
    // 비로그인: 이 대화의 최근 메시지를 같이 보낸다. (로그인은 서버가 DB에서 꺼냄)
    // 조건 ? A : B  → 로그인이면 빈 목록, 아니면 최근 10개에서 role·content만 뽑아서
    const history = loggedIn
      ? []
      : messages.slice(-HISTORY_MAX).map((m) => ({ role: m.role, content: m.content.slice(0, HISTORY_CONTENT_MAX) }));

    // [3] 서버 답을 기다리기 전에 화면부터 바꾼다 (set... 으로 state를 바꾸면 React가 화면을 다시 그림)
    setMessages((prev) => [...prev, userMessage]); // prev(기존 말풍선들) 뒤에 내 말풍선 추가
    setInput(""); // 입력창 비우기
    setPhoto(null); // 골라 둔 사진 비우기
    setError(""); // 이전 오류 문구 지우기
    setSending(true); // "답변 작성 중..." 표시 + 전송 버튼 잠금 (중복 전송 방지)

    // [4] 서버에 보내고 답을 기다린다. try 안에서 오류가 나면 catch로 간다
    try {
      // api(): client/src/api.ts. "/chat" → 실제 주소는 /api/chat (POST, 로그인 쿠키 포함)
      // await: 서버 답이 올 때까지 여기서 기다림 (그동안 화면은 "작성 중..."을 보여줌)
      const res = await api<ChatResponse>("/chat", {
        body: {
          message, // 질문 글자
          conversation_id: loggedIn ? (conversationId ?? undefined) : undefined, // 이어지는 대화 번호 (새 대화면 없음)
          history, // 비로그인만 채워짐
          image: image ?? undefined, // 사진 (없으면 이 칸은 아예 안 보내짐)
          lat: coords?.latitude, // ?. : 위치를 못 받았으면(null) 오류 없이 undefined
          lng: coords?.longitude,
        },
      });
      // [5] 성공: 서버가 준 답(res.reply)과 참고 자료(res.sources)로 봇 말풍선 추가
      setMessages((prev) => [
        ...prev,
        {
          key: nextKey(),
          role: "assistant",
          content: res.reply,
          hasImage: false,
          sources: res.sources,
          bins: res.bins,
          links: res.links,
        },
      ]);
      if (res.conversation) {
        setConversationId(res.conversation.id); // 새 대화였으면 서버가 만든 번호를 기억 → 다음 질문부터 이어짐
        refreshConversations(); // 왼쪽 대화 목록 다시 불러오기
      }
      if (res.photo) {
        setPhotoInfo(res.photo); // "오늘 무료 사진 N장 남음" 갱신
      }
    } catch (err) {
      // [6] 실패: 보낸 질문을 되돌려 놓아 다시 보낼 수 있게 한다.
      setMessages((prev) => prev.filter((m) => m.key !== userMessage.key)); // 이름표가 같은 내 말풍선만 빼기
      setInput(message); // 질문을 입력창에 되돌리기
      setPhoto(image); // 사진도 되돌리기
      setError(errorMessage(err, "챗봇이 지금 응답하지 못했어요.")); // 서버가 보낸 한국어 문구를 빨간 글씨로
    } finally {
      // [7] 성공이든 실패든 마지막에 항상 실행: "작성 중..." 끄고 버튼 다시 켜기
      setSending(false);
    }
  }

  // 전송 버튼을 눌렀을 때 (form 제출)
  function handleSubmit(e: FormEvent) {
    e.preventDefault(); // form의 기본 동작(페이지 새로고침)을 막음
    send(input);
  }

  // Enter = 보내기, Shift+Enter = 줄바꿈. 한글 입력 중(조합 중)에는 보내지 않는다.
  // (isComposing 확인이 없으면 한글 마지막 글자가 조합 중일 때 Enter가 두 번 처리되어 두 번 전송됨)
  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  }

  async function handlePhotoChange(file: File | undefined) {
    if (fileRef.current) {
      fileRef.current.value = ""; // 같은 사진을 다시 고를 수 있게
    }
    if (!file) {
      return;
    }
    setError("");
    try {
      setPhoto(await resizeImage(file));
    } catch (err) {
      setError(errorMessage(err, "사진을 불러오지 못했어요."));
    }
  }

  // ===== 🎤 음성 입력 (6단계 STT: 말 → 글) =====
  // 같은 버튼 하나로 녹음 시작과 끝을 번갈아 한다 (toggle = 켰다 껐다)
  // 흐름: 마이크 권한 → 녹음 → ⏹(또는 30초) → 녹음 파일 → 서버(/api/chat/stt) → 받은 글자를 입력창에 넣기
  // 서버 쪽 이어지는 곳: Server/voice.py 의 speech_to_text()
  async function toggleRecording() {
    // (가) 이미 녹음 중이면(= ⏹를 누름) 녹음기를 멈춘다 → 아래 등록해 둔 onstop이 실행됨
    if (recorderRef.current) {
      recorderRef.current.stop();
      return;
    }
    // (나) 브라우저가 녹음을 지원하는지 (아주 오래된 브라우저, localhost가 아닌 http 주소에서는 안 됨)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("이 브라우저는 음성 입력을 지원하지 않아요.");
      return;
    }

    // (다) 마이크 권한 받기. 처음이면 "마이크를 허용할까요?" 팝업이 뜬다
    //     stream = 마이크에서 계속 흘러나오는 소리. 거부하면 catch로 간다
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("마이크를 사용할 수 없어요. 브라우저에서 마이크 권한을 허용해 주세요.");
      return;
    }

    // (라) 녹음기 만들기
    //     MediaRecorder: 브라우저에 있는 녹음기. stream(마이크 소리)을 파일로 만들어 준다
    //     녹음 형식은 브라우저마다 달라서(크롬·엣지 webm, 사파리 mp4) 되는 것을 찾아서(find) 쓴다
    const mimeType = ["audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = []; // 녹음 조각을 모을 바구니
    const timer = window.setTimeout(() => recorder.stop(), RECORD_MAX_MS); // ⏹를 안 눌러도 30초 뒤 자동으로 멈춤

    // (마) 녹음기에 "이럴 땐 이렇게 해"를 등록한다. 지금 실행되는 게 아니라 그 일이 일어날 때 실행된다
    recorder.ondataavailable = (e) => chunks.push(e.data); // 녹음 조각이 나올 때마다 바구니에 담기
    // 녹음이 멈췄을 때(⏹ 또는 30초) 할 일
    recorder.onstop = async () => {
      window.clearTimeout(timer); // 30초 타이머 취소 (이미 멈췄으니)
      stream.getTracks().forEach((track) => track.stop()); // 마이크 끄기 (안 끄면 탭의 빨간 마이크 표시가 남음)
      recorderRef.current = null; // 녹음기 기억 지우기 → 다음에 누르면 새로 녹음 시작
      setRecording(false); // 버튼을 다시 🎤로
      setMicStream(null); // 소리 막대 없애고 입력창 다시 보이기

      // Blob = 브라우저 안의 "파일 덩어리". 바구니의 조각들을 녹음 파일 하나로 합친다
      const audio = new Blob(chunks, { type: recorder.mimeType });
      if (audio.size === 0) {
        return;
      }
      setTranscribing(true); // 입력창에 "글자로 바꾸는 중..."
      try {
        // chatApi.ts → 서버 /api/chat/stt → OpenAI 받아쓰기 → 글자
        const text = await speechToText(audio);
        // 입력창이 비었으면 받은 글자 그대로, 이미 써 있으면 뒤에 이어 붙이기 (500자까지)
        // 바로 전송하지 않는다: 잘못 알아들었을 때 고친 다음 직접 보내게
        setInput((prev) => (prev ? `${prev} ${text}` : text).slice(0, MESSAGE_MAX));
      } catch (err) {
        setError(errorMessage(err, "음성을 글자로 바꾸지 못했어요."));
      } finally {
        setTranscribing(false);
      }
    };

    // (바) 녹음 시작
    recorder.start();
    recorderRef.current = recorder; // 녹음기를 기억 → 다음에 버튼을 누르면 (가)에서 멈출 수 있게
    setError("");
    setRecording(true); // 버튼이 ⏹로
    setMicStream(stream); // 입력창 자리에 소리 막대 (components/VoiceMeter.tsx)
  }

  // ===== 🔊 음성 듣기 (7단계 TTS: 글 → 말) =====
  // 흐름: 봇 답변 글자 → 서버(/api/chat/tts) → mp3 파일 → 브라우저에서 재생
  // 서버 쪽 이어지는 곳: Server/voice.py 의 text_to_speech()
  async function togglePlay(message: Message) {
    // (가) 다른 말풍선이 재생 중이었으면 멈춘다 (두 소리가 겹치지 않게)
    audioRef.current?.pause();
    audioRef.current = null;
    // 같은 말풍선을 다시 눌렀으면 = "⏹ 멈추기" → 멈추기만 하고 끝
    if (playingKey === message.key) {
      setPlayingKey(null);
      return;
    }

    // (나) 이 말풍선의 버튼을 "⏹ 멈추기"로
    setPlayingKey(message.key);
    try {
      // (다) chatApi.ts → 서버 /api/chat/tts → OpenAI 음성 만들기 → mp3 파일(Blob)
      const blob = await textToSpeech(message.content);
      // (라) 재생기(Audio)는 "주소"로 소리를 찾는다. 받은 mp3에는 주소가 없으므로
      //     브라우저 안에서만 쓰는 임시 주소를 만든다 (예: blob:http://localhost:5173/abc...)
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url); // 브라우저의 소리 재생기
      // 다 재생되면: 임시 주소 지우기(메모리 정리) + 버튼을 다시 "🔊 듣기"로
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setPlayingKey((key) => (key === message.key ? null : key));
      };
      audioRef.current = audio; // 재생기를 기억 → 다른 걸 누르면 (가)에서 멈출 수 있게
      await audio.play(); // (마) 재생 시작
    } catch (err) {
      setPlayingKey(null);
      setError(errorMessage(err, "음성을 재생하지 못했어요."));
    }
  }

  const busy = sending || transcribing;

  return (
    <section className="chat">
      {/* 비로그인: 대화 목록 자리에 로그인 안내 (로그인 화면과 모양을 맞춤) */}
      {!loggedIn && (
        <aside className="chat-sidebar chat-guest-side">
          <p className="chat-guest-title">대화 기록</p>
          <p className="chat-guest-empty">로그인하면 대화가 여기에 저장돼요.</p>
          <ul className="chat-guest-benefits">
            <li>대화 최대 10개 저장</li>
            <li>사진으로 묻기 (하루 3장 무료)</li>
          </ul>
          <p className="chat-sidebar-note">지금 대화는 새로고침하면 사라져요.</p>
          <Link to="/login" className="primary-button chat-new">
            로그인
          </Link>
          <Link to="/register" className="chat-guest-register">
            회원가입
          </Link>
        </aside>
      )}

      {loggedIn && (
        <aside className="chat-sidebar">
          <button type="button" className="primary-button chat-new" onClick={startNewChat} disabled={sending}>
            + 새 대화
          </button>
          <p className="chat-sidebar-note">최근 대화 10개까지 저장돼요.</p>
          <ul className="chat-conversations">
            {conversations.map((c) => (
              <li key={c.id} className={c.id === conversationId ? "active" : ""}>
                <button
                  type="button"
                  className="chat-conversation-title"
                  onClick={() => openConversation(c.id)}
                  disabled={sending}
                  title={c.title}
                >
                  {c.title}
                </button>
                <button
                  type="button"
                  className="chat-conversation-delete"
                  onClick={() => deleteConversation(c.id)}
                  disabled={sending}
                  aria-label="대화 삭제"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}

      <div className="chat-main">
        <div className="chat-header">
          <h1>리빈봇</h1>
          <p>분리배출 방법과 근처 자판기를 물어보세요.</p>
        </div>

        <div className="chat-messages" ref={listRef}>
          <div className="chat-bubble assistant">
            안녕하세요! 리빈봇이에요. 버리기 헷갈리는 물건이나 근처 자판기를 물어보세요.
          </div>
          {messages.length === 0 && (
            <div className="chat-examples">
              {EXAMPLES.map((q) => (
                <button key={q} type="button" className="secondary-button" onClick={() => send(q)} disabled={busy}>
                  {q}
                </button>
              ))}
            </div>
          )}
          {messages.map((m) => (
            <div key={m.key} className={`chat-bubble ${m.role}`}>
              {m.image && <img src={m.image} alt="올린 사진" className="chat-photo" />}
              {!m.image && m.hasImage && <SavedPhoto messageId={m.dbId} />}
              {/* RAG 참고 자료가 있는 답이면 "환경부 지침 근거" 배지 */}
              {m.sources && m.sources.length > 0 && <span className="chat-badge">환경부 지침 근거</span>}
              <p>{m.content}</p>
              {/* 참고 자료: 서버가 RAG로 찾은 지침 항목. <details>는 누르면 펼쳐지는 칸 (교안 46쪽 expander) */}
              {m.sources && m.sources.length > 0 && (
                <details className="chat-sources">
                  <summary>참고 자료 {m.sources.length}개</summary>
                  <ul>
                    {m.sources.map((s) => (
                      <li key={`${s.page}-${s.detail}`}>
                        {s.detail}
                        <span className="chat-source-meta">
                          {s.source} {s.page}쪽
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {/* 자판기 안내: 누르면 지도에서 그 자판기 위치로 바로 이동 (/map?bin=번호) */}
              {m.bins && m.bins.length > 0 && (
                <ul className="chat-bins">
                  {m.bins.map((b) => (
                    <li key={b.id}>
                      <Link to={`/map?bin=${b.id}`} className="chat-bin">
                        <span className="chat-bin-name">{b.name}</span>
                        {b.address && <span className="chat-bin-address">{b.address}</span>}
                        <span className="chat-bin-meta">
                          {b.fill_level}% 참
                          {b.distance_km !== null && ` · ${formatDistance(b.distance_km)}`}
                          {` · ${b.hours} `}
                          <span className={b.open_now ? "bin-open" : "bin-closed"}>
                            {b.open_now ? "운영 중" : "운영 종료"}
                          </span>
                          <span className="chat-bin-go">지도에서 보기 →</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {/* 이동 버튼: 자판기 질문이면 [인증하러 가기], 포인트 질문이면 [포인트 내역 보기]·[환전하기] 등 */}
              {m.links && m.links.length > 0 && (
                <div className="chat-links">
                  {m.links.map((link) => (
                    <Link key={link.to} to={link.to} className="chat-link">
                      {link.label} →
                    </Link>
                  ))}
                </div>
              )}
              {/* 듣기 버튼: 봇 말풍선(assistant)에만. 재생 중인 말풍선만 "멈추기"로 바뀜 (7단계 togglePlay) */}
              {m.role === "assistant" && (
                <button
                  type="button"
                  className="chat-listen"
                  onClick={() => togglePlay(m)}
                  aria-label={playingKey === m.key ? "듣기 멈추기" : "소리로 듣기"}
                >
                  <Icon name={playingKey === m.key ? "stop" : "speaker"} size={16} />
                  {playingKey === m.key ? "멈추기" : "듣기"}
                </button>
              )}
            </div>
          ))}
          {/* 기다리는 동안: 점 세 개가 차례로 켜짐 (styles.css의 chat-dot 애니메이션) */}
          {sending && (
            <div className="chat-bubble assistant chat-waiting">
              답변 작성 중
              <span className="chat-dots">
                <span className="chat-dot" />
                <span className="chat-dot" />
                <span className="chat-dot" />
              </span>
            </div>
          )}
        </div>

        {error && <p className="form-error chat-error">{error}</p>}

        {photo && (
          <div className="chat-photo-preview">
            <img src={photo} alt="보낼 사진" />
            <button type="button" className="link-button" onClick={() => setPhoto(null)}>
              사진 빼기
            </button>
          </div>
        )}

        {/* 사진 남은 수: 입력창 바로 위 오른쪽에 작게 (로그인만) */}
        {loggedIn && photoInfo && <p className="chat-photo-info">{photoInfoText(photoInfo)}</p>}

        <form className="chat-form" onSubmit={handleSubmit}>
          {loggedIn && (
            <>
              <button
                type="button"
                className="chat-icon-button"
                onClick={() => fileRef.current?.click()}
                disabled={busy || (photoInfo !== null && photoInfo.today_count >= photoInfo.daily_max)}
                aria-label="사진 올리기"
                title="사진 올리기"
              >
                <Icon name="camera" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => handlePhotoChange(e.target.files?.[0])}
              />
            </>
          )}
          {/* 음성 입력 버튼(마이크): 누르면 녹음 시작, 다시 누르면(멈춤 네모) 끝 (6단계 toggleRecording). 비로그인도 사용 가능 */}
          <button
            type="button"
            className={recording ? "chat-icon-button recording" : "chat-icon-button"}
            onClick={toggleRecording}
            disabled={busy}
            aria-label={recording ? "녹음 끝내기" : "말로 입력하기"}
            title={recording ? "녹음 끝내기" : "말로 입력하기 (최대 30초)"}
          >
            <Icon name={recording ? "stop" : "mic"} />
          </button>
          {/* 녹음 중이면 입력창 대신 소리 막대 + 시간. 막대가 움직이면 마이크가 소리를 받고 있다는 뜻 */}
          {micStream ? (
            <VoiceMeter stream={micStream} maxMs={RECORD_MAX_MS} />
          ) : (
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={MESSAGE_MAX}
              rows={1}
              placeholder={transcribing ? "글자로 바꾸는 중..." : "질문을 입력하세요"}
              disabled={recording || transcribing}
            />
          )}
          <button type="submit" className="primary-button" disabled={busy || recording || (!input.trim() && !photo)}>
            전송
          </button>
        </form>
      </div>
    </section>
  );
}

// 다시 연 대화의 사진. 서버가 본인 사진인지 확인한 뒤 돌려준다.
// 저장 기능 이전에 올린 사진처럼 불러올 수 없으면 카메라 아이콘과 "사진" 글자만 보여준다.
function SavedPhoto({ messageId }: { messageId?: number }) {
  const [failed, setFailed] = useState(false);

  if (messageId === undefined || failed) {
    return (
      <span className="chat-photo-label">
        <Icon name="camera" size={16} />
        사진
      </span>
    );
  }
  return (
    <img
      src={`/api/chat/messages/${messageId}/image`}
      alt="올렸던 사진"
      className="chat-photo"
      onError={() => setFailed(true)}
    />
  );
}

function photoInfoText(info: PhotoInfo) {
  if (info.today_count >= info.daily_max) {
    return `오늘 사진 질문을 모두 썼어요. (하루 ${info.daily_max}장)`;
  }
  if (info.free_left > 0) {
    return `오늘 무료 사진 ${info.free_left}장 남음`;
  }
  return `무료 사진을 다 썼어요. 추가 사진은 1장에 ${info.next_cost}P (오늘 ${info.today_count}/${info.daily_max}장)`;
}
