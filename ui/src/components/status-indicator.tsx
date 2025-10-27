import { CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatusIndicatorProps {
  status: "active" | "inactive" | "error" | "warning";
  label: string;
  className?: string;
}

export function StatusIndicator({ status, label, className }: StatusIndicatorProps) {
  const getStatusConfig = () => {
    switch (status) {
      case "active":
        return {
          icon: CheckCircle2,
          color: "text-green-400",
          bgColor: "bg-green-400/10",
          text: "Active"
        };
      case "inactive":
        return {
          icon: XCircle,
          color: "text-gray-400",
          bgColor: "bg-gray-400/10",
          text: "Inactive"
        };
      case "error":
        return {
          icon: XCircle,
          color: "text-red-400",
          bgColor: "bg-red-400/10",
          text: "Error"
        };
      case "warning":
        return {
          icon: AlertCircle,
          color: "text-yellow-400",
          bgColor: "bg-yellow-400/10",
          text: "Warning"
        };
    }
  };

  const config = getStatusConfig();
  const Icon = config.icon;

  return (
    <div className={cn("flex items-center space-x-2 text-xs", className)}>
      <div className={cn("flex items-center space-x-1 px-2 py-1 rounded-full", config.bgColor)}>
        <Icon className={cn("h-3 w-3", config.color)} />
        <span className={cn("font-medium", config.color)}>{config.text}</span>
      </div>
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}
