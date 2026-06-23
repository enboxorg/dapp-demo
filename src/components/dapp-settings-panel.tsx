import { EyeIcon, EyeOffIcon, ListIcon, Rows3Icon, RotateCcwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDappSettings, type TaskDensity } from "@/lib/dapp-settings";

const densityOptions: Array<{
  value: TaskDensity;
  label: string;
  icon: typeof Rows3Icon;
}> = [
  { value: "comfortable", label: "Comfortable", icon: Rows3Icon },
  { value: "compact", label: "Compact", icon: ListIcon },
];

export function DappSettingsPanel() {
  const { settings, updateSettings, resetSettings } = useDappSettings();

  return (
    <section className="rounded-md border bg-card p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-normal">DApp Settings</h2>
          <p className="mt-1 text-sm text-muted-foreground">Local defaults for this demo.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={resetSettings}>
          <RotateCcwIcon className="mr-2 h-4 w-4" />
          Reset
        </Button>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="default-board-name">Default board name</Label>
          <Input
            id="default-board-name"
            value={settings.defaultBoardName}
            onChange={(event) => updateSettings({ defaultBoardName: event.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label>Task density</Label>
          <div className="grid grid-cols-2 gap-2">
            {densityOptions.map((option) => {
              const Icon = option.icon;
              return (
                <Button
                  key={option.value}
                  type="button"
                  variant={settings.taskDensity === option.value ? "secondary" : "outline"}
                  className="justify-start"
                  onClick={() => updateSettings({ taskDensity: option.value })}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  {option.label}
                </Button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-md border bg-muted/25 p-3 md:col-span-2">
          <Checkbox
            id="show-completed-tasks"
            checked={settings.showCompletedTasks}
            onCheckedChange={(checked) => updateSettings({ showCompletedTasks: checked === true })}
          />
          <Label htmlFor="show-completed-tasks" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm font-medium">
            {settings.showCompletedTasks ? (
              <EyeIcon className="h-4 w-4 text-muted-foreground" />
            ) : (
              <EyeOffIcon className="h-4 w-4 text-muted-foreground" />
            )}
            Show completed tasks
          </Label>
        </div>
      </div>
    </section>
  );
}
