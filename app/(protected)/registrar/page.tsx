import { DemoRegister } from "@/components/demo-register";
import { demoReferenceDate } from "@/lib/demo-seed";
import { Suspense } from "react";
import { RegisterAttendanceLoading } from "@/components/register-attendance-view";

export default function RegisterPage() {
  return <Suspense fallback={<RegisterAttendanceLoading />}><DemoRegister date={demoReferenceDate} /></Suspense>;
}
