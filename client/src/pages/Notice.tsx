
const notices = [
  {
    id: 1,
    title: "ReBin 서비스 이용 안내",
    date: "2026.11.25",
    content:
      "ReBin은 페트병 재활용을 돕기 위한 프로젝트 서비스입니다. 자판기 위치와 재활용 관련 기능을 이용해 보세요.",
    important: true,
  },
  {
    id: 2,
    title: "포인트 기능 안내",
    date: "2026.11.25",
    content:
      "재활용 활동을 통해 적립한 포인트는 마이페이지에서 확인할 수 있습니다.",
    important: false,
  },
  {
    id: 3,
    title: "서비스 테스트 안내",
    date: "2026.11.25",
    content:
      "현재 ReBin은 학교 프로젝트로 개발 및 테스트 중인 서비스입니다. 일부 기능과 데이터가 실제 운영 환경과 다를 수 있습니다.",
    important: false,
  },
];

export default function Notice() {
  return (
    <section className="notice-page">
      <div className="notice-header">
        <h1>공지사항</h1>
        <p>ReBin의 새로운 소식과 안내를 확인해 보세요.</p>
      </div>

      <div className="notice-list">
        {notices.map((notice) => (
          <article className="notice-item" key={notice.id}>
            <div className="notice-item-header">
              <div className="notice-title">
                {notice.important && (
                  <span className="notice-badge">공지</span>
                )}
                <h2>{notice.title}</h2>
              </div>
              <span className="notice-date">{notice.date}</span>
            </div>

            <p>{notice.content}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
