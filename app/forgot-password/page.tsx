import { AuthForm } from "@/components/auth-form";

export default function Page() {
  return <main><h1>Request a password reset</h1><AuthForm mode="forgot" /></main>;
}
