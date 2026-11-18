import { createContext, useContext } from "react";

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

export type AuthContextValue = {
  user: User | null;
  loading: boolean; // 처음 접속 시 로그인 여부 확인 중
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (name: string, phone: string) => Promise<void>; // 내 정보(이름·전화번호) 수정
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth는 AuthProvider 안에서만 사용할 수 있습니다.");
  }
  return ctx;
}
