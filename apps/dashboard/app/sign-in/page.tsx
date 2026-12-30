import { AuthForm } from "@/components/auth-form";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthForm mode="sign-in" next={String((await searchParams).next ?? "")} />;
}
