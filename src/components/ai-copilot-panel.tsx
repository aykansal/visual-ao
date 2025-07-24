import React, { useState, useRef, useEffect } from 'react';
import { useGlobalState } from '@/hooks/useGlobalStore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { 
  Bot, 
  User, 
  Send, 
  Loader, 
  Sparkles, 
  MessageCircle, 
  X,
  CheckCircle,
  AlertCircle,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { addNode } from '@/lib/events';
import { useReactFlow } from '@xyflow/react';
import { cn } from '@/lib/utils';

interface WorkflowNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: any;
}

interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  type: string;
}

interface AiCopilotPanelProps {
  className?: string;
}

const AiCopilotPanel: React.FC<AiCopilotPanelProps> = ({ className }) => {
  const {
    selectedPlatforms,
    chatHistory,
    addChatMessage,
    clearChatHistory,
    isAgentActive,
    setIsAgentActive,
    isChatPanelOpen,
    setIsChatPanelOpen,
    activeProcess
  } = useGlobalState();

  const [inputMessage, setInputMessage] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reactFlowInstance = useReactFlow();

  // Auto-scroll to bottom when new messages are added
  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [chatHistory]);

  // Focus input when panel opens
  useEffect(() => {
    if (isChatPanelOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isChatPanelOpen]);

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isGenerating || !activeProcess) {
      if (!activeProcess) {
        toast.error("Please select an active process first");
      }
      return;
    }

    if (selectedPlatforms.length === 0) {
      toast.error("Please select at least one platform in the sidebar");
      return;
    }

    const userMessage = {
      id: `user-${Date.now()}`,
      type: "user" as const,
      content: inputMessage.trim(),
      timestamp: new Date(),
    };

    addChatMessage(userMessage);
    setInputMessage("");
    setIsGenerating(true);
    setIsAgentActive(true);

    try {
      // Add thinking indicator
      const thinkingMessage = {
        id: `agent-thinking-${Date.now()}`,
        type: "agent" as const,
        content: "Analyzing your request and generating workflow...",
        timestamp: new Date(),
        metadata: { isThinking: true },
      };
      addChatMessage(thinkingMessage);

      // Call the copilot API
      const response = await fetch("/api/copilot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: userMessage.content,
          platforms: selectedPlatforms,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (!data.success || !data.workflow) {
        throw new Error("Invalid response from AI service");
      }

      // Apply the generated workflow to ReactFlow
      await applyWorkflowToCanvas(data.workflow);

      // Remove thinking indicator and add success response
      const successMessage = {
        id: `agent-${Date.now()}`,
        type: "agent" as const,
        content: data.message || "I've generated your workflow successfully! Check the canvas to see the new nodes and connections.",
        timestamp: new Date(),
        metadata: {
          workflowGenerated: true,
          nodesCount: data.workflow.nodes?.length || 0,
          edgesCount: data.workflow.edges?.length || 0,
        },
      };

      addChatMessage(successMessage);
      toast.success("Workflow generated successfully!");

      // Auto-fit the view to show all nodes
      setTimeout(() => {
        reactFlowInstance.fitView({ padding: 0.2, duration: 500 });
      }, 100);

    } catch (error) {
      console.error("Error generating workflow:", error);

      const errorMessage = {
        id: `agent-error-${Date.now()}`,
        type: "agent" as const,
        content: `I encountered an error while generating your workflow: ${error instanceof Error ? error.message : 'Unknown error'}. Please try again or refine your request.`,
        timestamp: new Date(),
        metadata: { isError: true },
      };

      addChatMessage(errorMessage);
      toast.error("Failed to generate workflow");
    } finally {
      setIsGenerating(false);
      setIsAgentActive(false);
    }
  };

  const applyWorkflowToCanvas = async (workflow: { nodes: WorkflowNode[]; edges: WorkflowEdge[] }) => {
    try {
      const currentNodes = reactFlowInstance.getNodes();
      const currentEdges = reactFlowInstance.getEdges();

      // Find the rightmost position of existing nodes to avoid overlap
      const rightmostX = currentNodes.reduce((max, node) => 
        Math.max(max, node.position.x + 200), 400
      );

      // Adjust positions of new nodes to place them to the right
      const adjustedNodes = workflow.nodes.map((node, index) => ({
        ...node,
        position: {
          x: rightmostX + node.position.x,
          y: node.position.y
        }
      }));

      // Add new nodes to the canvas
      reactFlowInstance.setNodes([...currentNodes, ...adjustedNodes]);
      
      // Add new edges to the canvas
      reactFlowInstance.setEdges([...currentEdges, ...workflow.edges]);

    } catch (error) {
      console.error("Error applying workflow to canvas:", error);
      throw new Error("Failed to apply workflow to canvas");
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const formatTimestamp = (timestamp: Date) => {
    return timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (!isChatPanelOpen) {
    return (
      <Button
        onClick={() => setIsChatPanelOpen(true)}
        className="fixed bottom-4 right-4 h-12 w-12 rounded-full shadow-lg z-50"
        size="icon"
        title="Open AI Copilot"
      >
        <Sparkles className="h-6 w-6" />
      </Button>
    );
  }

  return (
    <Card className={cn("fixed bottom-4 right-4 w-96 h-[500px] shadow-lg z-50 flex flex-col", className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Bot className="h-5 w-5 text-blue-500" />
          AI Workflow Generator
        </CardTitle>
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs">
            {selectedPlatforms.length} platform{selectedPlatforms.length !== 1 ? 's' : ''}
          </Badge>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => setIsChatPanelOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col p-4 pt-0">
        <ScrollArea className="flex-1 pr-4" ref={scrollAreaRef}>
          <div className="space-y-4">
            {chatHistory.length === 0 && (
              <div className="text-center p-4 text-muted-foreground">
                <Sparkles className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">
                  Describe the workflow you'd like to create and I'll generate it for you!
                </p>
                <p className="text-xs mt-1 opacity-75">
                  Example: "Create a token that airdrops when users send a claim message"
                </p>
              </div>
            )}

            {chatHistory.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "flex gap-3",
                  message.type === "user" ? "justify-end" : "justify-start"
                )}
              >
                {message.type === "agent" && (
                  <div className="flex-shrink-0">
                    <div className="h-8 w-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                      <Bot className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    </div>
                  </div>
                )}

                <div className={cn(
                  "max-w-[80%] rounded-lg px-3 py-2 text-sm",
                  message.type === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted"
                )}>
                  <div className="whitespace-pre-wrap">{message.content}</div>
                  
                  {message.metadata?.workflowGenerated && (
                    <div className="mt-2 flex items-center gap-2 text-xs opacity-75">
                      <CheckCircle className="h-3 w-3" />
                      Generated {message.metadata.nodesCount} nodes, {message.metadata.edgesCount} connections
                    </div>
                  )}

                  {message.metadata?.isError && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-red-400">
                      <AlertCircle className="h-3 w-3" />
                      Error occurred
                    </div>
                  )}

                  <div className="text-xs opacity-50 mt-1">
                    {formatTimestamp(message.timestamp)}
                  </div>
                </div>

                {message.type === "user" && (
                  <div className="flex-shrink-0">
                    <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center">
                      <User className="h-4 w-4 text-primary-foreground" />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="flex gap-2 mt-3">
          <Input
            ref={inputRef}
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={
              isGenerating
                ? "AI is generating your workflow..."
                : "Describe your workflow..."
            }
            disabled={isGenerating}
            className="flex-1"
          />
          <Button
            onClick={handleSendMessage}
            disabled={isGenerating || !inputMessage.trim() || !activeProcess}
            size="icon"
          >
            {isGenerating ? (
              <Loader className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>

        {chatHistory.length > 0 && (
          <div className="flex justify-center mt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={clearChatHistory}
              className="text-xs"
            >
              <Trash2 className="h-3 w-3 mr-1" />
              Clear Chat
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default AiCopilotPanel;
