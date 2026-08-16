import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { EvaluatorRubric, type RubricSide } from "./EvaluatorRubric";
import { RUBRIC_KEYS, type RubricKey, type ScoreState } from "@/types/evaluator";

function empty(): ScoreState {
  return RUBRIC_KEYS.reduce((acc, k) => ({ ...acc, [k]: null }), {} as ScoreState);
}

function useSide(id: "a" | "b", letter: string, label: string, initial: ScoreState): RubricSide {
  const [scores, setScores] = useState<ScoreState>(initial);
  return {
    id,
    letter,
    label,
    scores,
    onScore: (k: RubricKey, v: number) => setScores((s) => ({ ...s, [k]: v })),
  };
}

function Demo() {
  const a = useSide("a", "A", "Cuento A", { ...empty(), sensicality: 8, novelty: 6 });
  const b = useSide("b", "B", "Cuento B", { ...empty(), sensicality: 5 });
  return <EvaluatorRubric sides={[a, b]} />;
}

const emptySide = (id: "a" | "b", letter: string, label: string): RubricSide => ({
  id,
  letter,
  label,
  scores: empty(),
  onScore: () => {},
});

const meta = {
  title: "Evaluator/EvaluatorRubric",
  component: EvaluatorRubric,
  tags: ["autodocs"],
  args: { sides: [emptySide("a", "A", "Cuento A"), emptySide("b", "B", "Cuento B")] },
} satisfies Meta<typeof EvaluatorRubric>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Interactiva: Story = { render: () => <Demo /> };
