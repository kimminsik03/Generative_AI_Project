import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api";
import { AuthContext, type RegisterInput, type User } from "./AuthContext";

type UserResponse = { user: User };

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // 처음 접속했을 때 쿠키로 로그인 상태 확인
  useEffect(() => {
    api<UserResponse>("/auth/me")
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const res = await api<UserResponse>("/auth/login", { body: { email, password } });
    setUser(res.user);
  }

  async function register(input: RegisterInput) {
    const res = await api<UserResponse>("/auth/register", { body: input });
    setUser(res.user);
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
  }

  async function updateProfile(name: string, phone: string) {
    const res = await api<UserResponse>("/auth/me", { method: "PATCH", body: { name, phone } });
    setUser(res.user); // 상단 메뉴의 이름도 바로 바뀜
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    await api("/auth/password", {
      body: { current_password: currentPassword, new_password: newPassword },
    });
  }

  // 회원 탈퇴: 서버가 비밀번호를 확인하고 계정을 지움 → 화면도 로그아웃 상태로
  async function deleteAccount(password: string) {
    await api("/auth/me", { method: "DELETE", body: { password } });
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, updateProfile, changePassword, deleteAccount }}
    >
      {children}
    </AuthContext.Provider>
  );
}
