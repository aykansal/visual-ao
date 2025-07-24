import React, { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  useGlobalState,
  ChatMessage,
} from "@/hooks/useGlobalStore";
import {
  Loader,
  Send,
  MessageCircle,
  X,
  Bot,
  User,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { addWorkflow } from "@/lib/events";

interface CopilotChatProps {
  className?: string;
}

export default function CopilotChat({ className }: CopilotChatProps) {
  const [inputMessage, setInputMessage] = useState("");
  const [thinkingMessageId, setThinkingMessageId] = useState<string | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    selectedPlatforms,
    chatHistory,
    addChatMessage,
    removeChatMessage,
    clearChatHistory,
    isAgentActive,
    setIsAgentActive,
    agentState,
    setAgentState,
    isChatPanelOpen,
    setIsChatPanelOpen,
    activeProcess,
  } = useGlobalState();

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
    if (!inputMessage.trim() || isAgentActive || !activeProcess) {
      if (!activeProcess) {
        toast.error("Please select an active process first");
      }
      return;
    }

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      type: "user",
      content: inputMessage.trim(),
      timestamp: new Date(),
    };

    addChatMessage(userMessage);
    setInputMessage("");
    setIsAgentActive(true);
    setAgentState("thinking");

    try {
      // Add thinking indicator
      // const thinkingId = `agent-thinking-${Date.now()}`;
      // const thinkingMessage: ChatMessage = {
      //   id: thinkingId,
      //   type: "agent",
      //   content: "I'm analyzing your request...",
      //   timestamp: new Date(),
      //   metadata: { isThinking: true },
      // };
      // addChatMessage(thinkingMessage);
      // setThinkingMessageId(thinkingId);

      // Call the backend API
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
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to generate workflow');
      }

      // Apply the generated workflow to ReactFlow using event system
      if (data.workflow && data.workflow.nodes && data.workflow.edges) {
        // Use the event system to add the workflow to the main canvas
        addWorkflow(data.workflow.nodes, data.workflow.edges);

        // Remove thinking indicator and add actual response
        if (thinkingMessageId) {
          removeChatMessage(thinkingMessageId);
          setThinkingMessageId(null);
        }
        
        const agentMessage: ChatMessage = {
          id: `agent-${Date.now()}`,
          type: "agent",
          content: `I've generated a workflow with ${data.workflow.nodes.length} nodes and ${data.workflow.edges.length} connections based on your request. ${data.message || ''}`,
          timestamp: new Date(),
          metadata: {
            graphUpdate: true,
            workflowGenerated: true,
            nodesCount: data.workflow.nodes.length,
            edgesCount: data.workflow.edges.length,
          },
        };

        addChatMessage(agentMessage);
        setAgentState("idle");
      } else {
        throw new Error('Invalid workflow data received');
      }
    } catch (error) {
      console.error("Error sending message:", error);

      // Remove thinking indicator
      if (thinkingMessageId) {
        removeChatMessage(thinkingMessageId);
        setThinkingMessageId(null);
      }

      const errorMessage: ChatMessage = {
        id: `agent-error-${Date.now()}`,
        type: "agent",
        content: error instanceof Error ? 
          `Sorry, I encountered an error: ${error.message}. Please try again.` :
          "I'm sorry, I encountered an error processing your request. Please try again.",
        timestamp: new Date(),
        metadata: { isError: true },
      };

      addChatMessage(errorMessage);
      toast.error("Failed to generate workflow");
      setAgentState("idle");
    } finally {
      setIsAgentActive(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleConfirmation = async (confirmed: boolean) => {
    if (!activeProcess) return;

    const confirmationMessage: ChatMessage = {
      id: `user-confirmation-${Date.now()}`,
      type: "user",
      content: confirmed ? "Yes, proceed" : "No, cancel",
      timestamp: new Date(),
    };

    addChatMessage(confirmationMessage);
    setAgentState("thinking");

    // Send confirmation to backend
    try {
      const userId = `process-${activeProcess}`;
      const response = await fetch("/api/agent/confirm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          confirmed,
          userId: userId,
        }),
      });

      if (response.ok) {
        const data = await response.json();

        // If the confirmation resulted in graph updates, apply them
        if (data.graphUpdate) {
          // await GraphSyncService.updateReactFlowFromSession(
          //   userId,
          //   (nodes) => reactFlowInstance.setNodes(nodes),
          //   (edges) => reactFlowInstance.setEdges(edges)
          // );

          // Note: Auto-fit view is handled by the main ReactFlow component
          // when it receives the add-workflow event
        }

        const agentMessage: ChatMessage = {
          id: `agent-${Date.now()}`,
          type: "agent",
          content:
            data.message ||
            (confirmed ? "Action completed!" : "Action cancelled."),
          timestamp: new Date(),
        };
        addChatMessage(agentMessage);
      }
    } catch (error) {
      console.error("Error sending confirmation:", error);
      const errorMessage: ChatMessage = {
        id: `agent-error-${Date.now()}`,
        type: "agent",
        content: "I encountered an error processing your confirmation.",
        timestamp: new Date(),
      };
      addChatMessage(errorMessage);
    } finally {
      setAgentState("idle");
    }
  };

  const getAgentStateDisplay = () => {
    switch (agentState) {
      case "thinking":
        return (
          <div className="flex items-center gap-2 text-sm text-muted-foreground p-2">
            <Loader className="h-4 w-4 animate-spin" />
            Agent is thinking...
          </div>
        );
      case "executing":
        return (
          <div className="flex items-center gap-2 text-sm text-muted-foreground p-2">
            <Loader className="h-4 w-4 animate-spin" />
            Executing actions...
          </div>
        );
      case "waiting_for_user":
        return (
          <div className="flex items-center gap-2 text-sm text-yellow-600 p-2">
            <MessageCircle className="h-4 w-4" />
            Waiting for your confirmation...
          </div>
        );
      default:
        return null;
    }
  };

  if (!isChatPanelOpen) {
    return (
      <Button
        onClick={() => setIsChatPanelOpen(true)}
        className="fixed bottom-4 right-4 px-4 rounded-full shadow-lg z-50 flex items-center gap-2"
      >
        <MessageCircle className="h-5 w-5" />
        <span>Ask Anon</span>
      </Button>
    );
  }

  return (
    <Card
      className={cn(
        "fixed bottom-4 right-4 w-96 h-[500px] shadow-lg z-50 flex flex-col",
        className
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Bot className="h-5 w-5 text-blue-500" />
          Visual AO x TryAnon
        </CardTitle>
        <div className="flex items-center gap-2">
          {agentState !== "idle" && (
            <div className="h-2 w-2 bg-blue-500 rounded-full animate-pulse" />
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsChatPanelOpen(false)}
            className="h-8 w-8"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col p-4 pt-0">
        <ScrollArea className="flex-1 pr-4" ref={scrollAreaRef}>
          <div className="space-y-4">
            {chatHistory.length === 0 && (
              <div className="text-center text-muted-foreground p-4">
                <Bot className="h-8 w-8 mx-auto mb-2 text-blue-500" />
                <p className="text-sm">
                  Hi! I'm your Visual AO Co-pilot. I can help you build
                  workflows using natural language.
                </p>
                <div className="text-xs mt-3 space-y-1">
                  <p className="font-medium">Try saying:</p>
                  <p>"Create a handler for ping messages"</p>
                  <p>"Add a token transfer workflow"</p>
                  <p>"Connect the handler to a message node"</p>
                  <p>"Add a conditional check for balance"</p>
                </div>
                {!activeProcess && (
                  <p className="text-xs mt-3 text-orange-600">
                    ⚠️ Please select an active process first
                  </p>
                )}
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
                  <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                    <Bot className="h-4 w-4 text-blue-600" />
                  </div>
                )}

                <div
                  className={cn(
                    "max-w-[280px] rounded-lg p-3 text-sm",
                    message.type === "user"
                      ? "bg-blue-500 text-white"
                      : "bg-muted"
                  )}
                >
                  {message.metadata?.isThinking ? (
                    <div className="flex items-center gap-2">
                      <Loader className="h-3 w-3 animate-spin" />
                      {message.content}
                    </div>
                  ) : (
                    <p>{message.content}</p>
                  )}

                  {message.metadata?.needsConfirmation &&
                    message.type === "agent" && (
                      <div className="flex gap-2 mt-3">
                        <Button
                          size="sm"
                          onClick={() => handleConfirmation(true)}
                          disabled={isAgentActive}
                          className="h-8"
                        >
                          <CheckCircle className="h-3 w-3 mr-1" />
                          Yes
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleConfirmation(false)}
                          disabled={isAgentActive}
                          className="h-8"
                        >
                          <XCircle className="h-3 w-3 mr-1" />
                          No
                        </Button>
                      </div>
                    )}
                </div>

                {message.type === "user" && (
                  <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0">
                    <User className="h-4 w-4 text-gray-600" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>

        {getAgentStateDisplay()}

        <div className="flex gap-2 mt-3">
          <Input
            ref={inputRef}
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={
              isAgentActive
                ? "Agent is processing..."
                : "Describe what you want to build..."
            }
            disabled={isAgentActive}
            className="flex-1"
          />
          <Button
            onClick={handleSendMessage}
            disabled={!inputMessage.trim() || isAgentActive}
            size="icon"
          >
            {isAgentActive ? (
              <Loader className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>

        {chatHistory.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearChatHistory}
            className="mt-2 h-8 text-xs"
          >
            Clear chat
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
