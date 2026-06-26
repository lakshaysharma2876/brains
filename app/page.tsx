import { BrainApp } from "@/components/brain/BrainApp";
import { ClientAuthGate } from "@/components/brain/ClientAuthGate";

export default function Page() {
  return (
    <ClientAuthGate>
      <BrainApp mode="client" />
    </ClientAuthGate>
  );
}
