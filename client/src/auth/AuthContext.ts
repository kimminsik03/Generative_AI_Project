import { createContext, useContext } from "react";

// 비밀번호 길이 (서버 auth.py의 PASSWORD_MIN·PASSWORD_MAX와 같게). 입력칸 maxLength로 30자 넘게는 안 쳐짐
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 30;

export type User = {
  id: string;
  email: string;
  name: string;
  phone: string;
};

export type RegisterInput = {
  email: string;
  password: string;
  name: string;
  phone: string;
};

type AuthContextValue = {
  user: User | null;
  loading: boolean; // 처음 접속 시 로그인 여부 확인 중
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (name: string, phone: string) => Promise<void>; // 내 정보(이름·전화번호) 수정
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>; // 회원 탈퇴 (비밀번호 확인 후, 기록까지 모두 삭제)
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth는 AuthProvider 안에서만 사용할 수 있습니다.");
  }
  return ctx;
}
