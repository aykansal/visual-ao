import React, { useEffect, useState } from "react";
import { useGlobalState } from "@/hooks/useGlobalStore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Loader, Layers, CheckCircle2, Settings, Workflow } from "lucide-react";

interface Platform {
  name: string;
  description: string;
  functions: Array<{
    name: string;
    description: string;
    nodeType: string;
  }>;
}

const PlatformSelector: React.FC = () => {
  const { selectedPlatforms, togglePlatform } = useGlobalState();
  const [availablePlatforms, setAvailablePlatforms] = useState<Platform[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    // Load available platforms
    const loadPlatforms = async () => {
      try {
        setLoading(true);
        // In a real app, you might fetch this from an API
        // For now, we'll use the static platform definitions
        const platforms: Platform[] = [
          {
            name: "Bazar",
            description:
              "A decentralized atomic asset exchange built on the permaweb",
            functions: [
              {
                name: "createToken",
                description: "Creates a new token",
                nodeType: "token",
              },
              {
                name: "airdrop",
                description: "Airdrops tokens to users",
                nodeType: "send-message",
              },
              {
                name: "handleMessage",
                description: "Handles incoming messages",
                nodeType: "handler",
              },
              {
                name: "conditionalAction",
                description: "Conditional logic execution",
                nodeType: "conditional",
              },
              {
                name: "createLoop",
                description: "Creates repeating actions",
                nodeType: "loop",
              },
            ],
          },
          {
            name: "Ario",
            description:
              "First permanent cloud network to create and host verifiably",
            functions: [
              {
                name: "createAutomatedToken",
                description: "Creates tokens with automation",
                nodeType: "token",
              },
              {
                name: "automatedHandler",
                description: "Automated message handling",
                nodeType: "handler",
              },
              {
                name: "scheduleTask",
                description: "Schedules recurring tasks",
                nodeType: "loop",
              },
              {
                name: "smartConditional",
                description: "Intelligent conditional logic",
                nodeType: "conditional",
              },
            ],
          },
        ];
        setAvailablePlatforms(platforms);
      } catch (error) {
        console.error("Error loading platforms:", error);
      } finally {
        setLoading(false);
      }
    };

    loadPlatforms();
  }, []);

  const selectedCount = selectedPlatforms.length;

  return (
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="w-full justify-between text-sm shadow-none !bg-muted border-muted-foreground/30 rounded-md hover:scale-[101%] transition-all duration-100"
        >
          <div className="flex items-center gap-2">
            <Settings size={14} />
            <span>
              {selectedCount === 0
                ? "Select Platforms"
                : `${selectedCount} Platform${
                    selectedCount > 1 ? "s" : ""
                  } Selected`}
            </span>
          </div>
          <Workflow size={14} className="text-muted-foreground" />
        </Button>
      </DialogTrigger>

      <DialogContent className="!bg-muted max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Workflow size={18} />
            Arweave Products
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 max-h-96 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center p-4">
              <Loader className="h-6 w-6 animate-spin" />
              <span className="ml-2 text-sm">Loading platforms...</span>
            </div>
          ) : (
            <>
              {availablePlatforms.map((platform) => {
                const isSelected = selectedPlatforms.includes(
                  platform.name.toLowerCase()
                );

                return (
                  <Card
                    key={platform.name}
                    className={`transition-all cursor-pointer`}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            {isSelected && (
                              <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0" />
                            )}
                            <h4 className="text-sm font-semibold truncate">
                              {platform.name}
                            </h4>
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">
                            {platform.description}
                          </p>
                          {/* <div className="text-xs text-muted-foreground">
                            {platform.functions.length} available functions
                          </div> */}
                        </div>
                        <Switch
                          checked={isSelected}
                          onCheckedChange={() =>
                            togglePlatform(platform.name.toLowerCase())
                          }
                        />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PlatformSelector;
