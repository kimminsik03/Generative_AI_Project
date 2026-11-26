
const faqItems = [
  {
    question: "ReBin은 어떤 서비스인가요?",
    answer:
      "ReBin은 페트병 재활용을 돕는 서비스입니다. 가까운 무인 회수기의 위치를 확인하고 재활용 활동에 참여할 수 있습니다.",
  },
  {
    question: "가까운 자판기는 어떻게 확인하나요?",
    answer:
      "상단 메뉴의 지도 또는 홈 화면의 가까운 자판기 영역에서 확인할 수 있습니다.",
  },
  {
    question: "포인트는 어디서 확인하나요?",
    answer:
      "로그인 후 홈 화면이나 마이페이지에서 보유 포인트와 포인트 내역을 확인할 수 있습니다.",
  },
  {
    question: "회원 정보를 변경하려면 어떻게 하나요?",
    answer:
      "로그인 후 마이페이지에서 계정 관련 정보를 확인할 수 있습니다.",
  },
  {
    question: "챗봇은 어떤 기능인가요?",
    answer:
      "챗봇 메뉴에서 재활용과 분리배출에 관한 질문을 할 수 있습니다.",
  },
];

export default function Faq() {
  return (
    <section className="faq-page">
      <div className="faq-header">
        <h1>자주 묻는 질문</h1>
        <p>ReBin 이용에 관한 궁금한 점을 확인해 보세요.</p>
      </div>

      <div className="faq-list">
        {faqItems.map((item, index) => (
          <details className="faq-item" key={index}>
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
