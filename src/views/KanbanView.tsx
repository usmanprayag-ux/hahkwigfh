import { useMemo, useState } from 'react';
import {
  closestCorners,
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, GripVertical, Plus } from 'lucide-react';
import { Task, TaskStatus } from '../types';
import { PRIORITY_LABEL } from '../constants';
import { formatDeadlineLabel, getSubtaskProgress, isTaskOverdue } from '../utils/taskUtils';
import { useTaskFlowStore } from '../store/useTaskFlowStore';

const COLUMNS: Array<{ id: TaskStatus; title: string }> = [
  { id: 'todo', title: 'To Do' },
  { id: 'in_progress', title: 'In Progress' },
  { id: 'completed', title: 'Completed' },
];

function KanbanCard({ task, overlay = false }: { task: Task; overlay?: boolean }) {
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { status: task.status },
  });

  const style = overlay
    ? undefined
    : {
        transform: CSS.Transform.toString(transform),
        transition,
      };

  const overdue = isTaskOverdue(task);
  const progress = getSubtaskProgress(task);
  const priorityColor =
    task.priority === 'high'
      ? 'text-[#EF4444]'
      : task.priority === 'medium'
      ? 'text-[#D97706] dark:text-[#F59E0B]'
      : 'text-[#16A34A]';

  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      style={style}
      className={`rounded-2xl p-3.5 transition-all ${
        isDragging ? 'opacity-40' : ''
      } ${
        overlay
          ? 'glass-panel border border-[#111113] dark:border-zinc-300 shadow-2xl rotate-1'
          : 'glass-card glass-card-hover'
      }`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag ${task.title}`}
          className="mt-0.5 text-zinc-300 hover:text-zinc-500 dark:text-zinc-600 dark:hover:text-zinc-300 cursor-grab active:cursor-grabbing touch-none shrink-0"
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => openTaskModal(task)}
          className="text-left min-w-0 flex-1 cursor-pointer"
        >
          <p
            className={`text-sm font-medium leading-snug break-words ${
              task.status === 'completed'
                ? 'line-through text-zinc-400'
                : 'text-[#111113] dark:text-zinc-100'
            }`}
          >
            {task.title}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className={`font-medium ${priorityColor}`}>{PRIORITY_LABEL[task.priority]}</span>
            <span aria-hidden="true">·</span>
            <span>{task.category}</span>
            {task.deadline && (
              <>
                <span aria-hidden="true">·</span>
                <span className={`inline-flex items-center gap-1 tabular-nums ${overdue ? 'text-[#EF4444]' : ''}`}>
                  <Calendar className="w-3 h-3" />
                  {formatDeadlineLabel(task.deadline, task.status)}
                </span>
              </>
            )}
          </p>

          {progress.total > 0 && (
            <div className="mt-2.5 flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              <div className="flex-1 h-1 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div className="h-full bg-[#18181B] dark:bg-zinc-200" style={{ width: `${progress.percent}%` }} />
              </div>
              <span>
                {progress.done}/{progress.total}
              </span>
            </div>
          )}
        </button>
      </div>
    </div>
  );
}

function KanbanColumn({
  id,
  title,
  tasks,
}: {
  id: TaskStatus;
  title: string;
  tasks: Task[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);

  return (
    <div
      ref={setNodeRef}
      className={`rounded-2xl p-4 flex flex-col min-h-[420px] transition-all ${
        isOver
          ? 'bg-zinc-50/70 dark:bg-zinc-950/35 border border-zinc-400 dark:border-zinc-500 shadow-lg shadow-zinc-500/10'
          : 'glass-subtle'
      }`}
    >
      <div className="flex items-center justify-between mb-3 px-0.5">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
            {title}
          </h2>
          <span className="font-mono text-xs text-zinc-400 tabular-nums">{tasks.length}</span>
        </div>
        {id === 'todo' && (
          <button
            type="button"
            onClick={() => openTaskModal(null)}
            aria-label="Add task to To Do"
            className="p-1 rounded-md text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2.5 flex-1">
          {tasks.map((task) => (
            <KanbanCard key={task.id} task={task} />
          ))}
          {tasks.length === 0 && (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700/80 py-10 text-center text-xs text-zinc-400">
              Drop tasks here
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export function KanbanView() {
  const tasks = useTaskFlowStore((s) => s.tasks);
  const moveTaskStatus = useTaskFlowStore((s) => s.moveTaskStatus);
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 5 } })
  );

  const activeTasks = useMemo(() => tasks.filter((t) => !t.archived), [tasks]);

  const byColumn = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = { todo: [], in_progress: [], completed: [] };
    for (const t of activeTasks) {
      map[t.status].push(t);
    }
    return map;
  }, [activeTasks]);

  const activeTask = activeTasks.find((t) => t.id === activeId) || null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (!over) return;

    const draggedId = String(active.id);
    const overId = String(over.id);

    let targetStatus: TaskStatus | null = null;
    if (overId === 'todo' || overId === 'in_progress' || overId === 'completed') {
      targetStatus = overId;
    } else {
      const overTask = activeTasks.find((t) => t.id === overId);
      if (overTask) targetStatus = overTask.status;
    }

    if (targetStatus) {
      await moveTaskStatus(draggedId, targetStatus);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
            Kanban Board
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Drag tasks between columns to update status and earn XP on completion.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openTaskModal(null)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add task
        </button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          {COLUMNS.map((col) => (
            <KanbanColumn
              key={col.id}
              id={col.id}
              title={col.title}
              tasks={byColumn[col.id]}
            />
          ))}
        </div>

        <DragOverlay>{activeTask ? <KanbanCard task={activeTask} overlay /> : null}</DragOverlay>
      </DndContext>
    </div>
  );
}
