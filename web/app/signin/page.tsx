import { Suspense } from "react";
import SignIn from "./SignIn";

export const metadata = { title: "Sign in — Elle" };

export default function SignInPage() {
  return <Suspense><SignIn /></Suspense>;
}
