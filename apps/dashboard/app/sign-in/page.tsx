import { AuthForm } from "@/components/auth-form";
import { HelpLine } from "@/components/help-line";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthForm mode="sign-in" next={String((await searchParams).next ?? "")} help={<HelpLine message="Hello, I cannot sign in to FashionOS. " className="mt-3 text-center" />} />;
}
