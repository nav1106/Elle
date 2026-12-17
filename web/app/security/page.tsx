import SecurityReport from "@/components/SecurityReport";

export const metadata = {
  title: "Firewall results — Elle",
  description: "We tried to break the firewall around Elle's assistant. Every test case runs through the real firewall code in your browser.",
};

export default function Security() {
  return <SecurityReport />;
}
