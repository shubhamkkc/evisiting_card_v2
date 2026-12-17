import JellyAuthShell from "@/components/JellyAuthShell";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <JellyAuthShell>{children}</JellyAuthShell>;
}
