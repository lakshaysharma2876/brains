import { BrainApp } from "@/components/brain/BrainApp";
import { ClientAuthGate } from "@/components/brain/ClientAuthGate";

export default function TongClientPage() {
  return (
    <ClientAuthGate>
      <BrainApp mode="client" />
    </ClientAuthGate>
  );
}
