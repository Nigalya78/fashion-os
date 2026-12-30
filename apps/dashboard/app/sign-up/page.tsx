import { AuthForm } from "@/components/auth-form";

export default async function SignUp({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthForm mode="sign-up" next={String((await searchParams).next ?? "")} />;
}
