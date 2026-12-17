import { useState, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { id: string };

function Row<T extends Item>({
  item,
  render,
}: {
  item: T;
  render: (item: T, handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label="Drag to reorder"
      className="flex h-10 w-7 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
    >
      <GripVertical className="size-4" />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) ?? "none", transition: transition ?? "none" }}
      className={cn("relative list-none", isDragging && "z-10 opacity-90")}
    >
      {render(item, handle)}
    </li>
  );
}

/** Vertical drag-to-reorder list. `onReorder` receives the new order and saves it. */
export function SortableList<T extends Item>({
  items,
  onReorder,
  render,
  className,
}: {
  items: T[];
  onReorder: (next: T[]) => Promise<void>;
  render: (item: T, handle: ReactNode) => ReactNode;
  className?: string;
}) {
  const [pending, setPending] = useState<T[] | null>(null);
  const shown = pending ?? items;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = shown.findIndex((i) => i.id === e.active.id);
    const to = shown.findIndex((i) => i.id === e.over?.id);
    if (from < 0 || to < 0) return;
    const next = arrayMove(shown, from, to);
    setPending(next);
    try {
      await onReorder(next);
    } finally {
      setPending(null);
    }
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={shown.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className={className}>
          {shown.map((item) => (
            <Row key={item.id} item={item} render={render} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
