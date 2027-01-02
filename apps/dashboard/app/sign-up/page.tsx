import { AuthForm } from "@/components/auth-form";
import { HelpLine } from "@/components/help-line";

export default async function SignUp({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthForm mode="sign-up" next={String((await searchParams).next ?? "")} help={<HelpLine message="Hello, I want to open a shop on FashionOS and have a question. " className="mt-3 text-center" />} />;
}
