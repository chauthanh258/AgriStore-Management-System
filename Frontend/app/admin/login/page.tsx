import { AuthShell } from "../../../components/auth/auth-shell";
import { LoginForm } from "../../../components/auth/login-form";

export default function AdminLoginPage() {
  return (
    <AuthShell mode="login" portal="admin">
      <LoginForm portal="admin" />
    </AuthShell>
  );
}
