import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MarkBubble, type MarkBubbleState } from "./MarkBubble";

const fakeStory =
  "Habia una vez un escarabajo curioso que vivia en el jardin de una vieja casona. Cada manana, antes de que saliera el sol, recorria los senderos buscando gotas de rocio que reflejaran el cielo.";

function MarkPanelDemo({ placement }: { placement: "floating" | "sidebar" }) {
  const [bubble, setBubble] = useState<MarkBubbleState>({
    start: 10,
    end: 30,
    x: 200,
    y: 150,
    note: "",
    panel: "mark",
    refineInstructions: "",
  });
  return (
    <div className="relative min-h-125 w-full max-w-100 bg-surface p-4">
      <MarkBubble
        bubble={bubble}
        draftText={fakeStory}
        generationId="gen-1"
        refineBusy={false}
        refineLocked={false}
        bubbleRefineError={null}
        placement={placement}
        onPointerDownContent={() => {}}
        onCancel={() => {}}
        onConfirmMark={() => {}}
        onOpenRefinePanel={() => setBubble((b) => ({ ...b, panel: "refine" }))}
        onMarkNoteChange={(note) => setBubble((b) => ({ ...b, note }))}
        onRefineInstructionsChange={(v) => setBubble((b) => ({ ...b, refineInstructions: v }))}
        onRefineBackToMarkPanel={() => setBubble((b) => ({ ...b, panel: "mark" }))}
        onSubmitRefineFromBubble={() => {}}
      />
    </div>
  );
}

const meta: Meta<typeof MarkBubble> = {
  title: "Story/MarkBubble",
  component: MarkBubble,
  parameters: { layout: "centered" },
};
export default meta;

type Story = StoryObj<typeof MarkBubble>;

export const SidebarMarkPanel: Story = {
  render: () => <MarkPanelDemo placement="sidebar" />,
};

export const FloatingMarkPanel: Story = {
  render: () => <MarkPanelDemo placement="floating" />,
};
