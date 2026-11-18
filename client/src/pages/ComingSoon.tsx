import { Link } from "react-router-dom";

// 아직 만들지 않은 페이지 자리 표시 (인증, 포인트 내역, 환전)
export default function ComingSoon({ title }: { title: string }) {
  return (
    <section>
      <h1>{title}</h1>
      <p>준비 중인 기능입니다.</p>
      <Link to="/">홈으로</Link>
    </section>
  );
}
