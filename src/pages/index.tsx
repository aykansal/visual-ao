import { LeftSidebar } from "@/components/left-sidebar";
import { RightSidebar } from "@/components/right-sidebar";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import Main from "./main";
import Output from "@/components/output";
import { useEffect, useRef, useState } from "react";
import { ImperativePanelHandle } from "react-resizable-panels";
import { useGlobalState } from "@/hooks/useGlobalStore";
import { getResults } from "@/lib/aos";
import { toast } from "sonner";
import Ansi from "ansi-to-react";
import TopBar from "@/components/top-bar";
import { Guide } from "@/components/guide";
import CopilotChat from "@/components/copilot-chat";

export default function Index() {
  const consoleRef = useRef<ImperativePanelHandle>(null);
  const sidebarRef = useRef<ImperativePanelHandle>(null);
  const { setConsoleRef, setSidebarRef } = useGlobalState();
  const { activeProcess, addOutput } = useGlobalState();
  const [consoleSize, setConsoleSize] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (consoleRef.current) {
      setConsoleRef(consoleRef);
    }
  }, [consoleRef, setConsoleRef]);

  useEffect(() => {
    if (sidebarRef.current) {
      setSidebarRef(sidebarRef);
    }
  }, [sidebarRef, setSidebarRef]);

  useEffect(() => {
    if (!mounted || !activeProcess) {
      const intervalId = localStorage.getItem("intervalId");
      if (intervalId) {
        clearInterval(intervalId);
      }
      return;
    }

    const intervalId = setInterval(async () => {
      const cursor = typeof window !== 'undefined' ? localStorage.getItem("cursor") || "" : "";
      const res = await getResults(activeProcess, cursor);
      
      if (typeof window !== 'undefined') {
        localStorage.setItem("cursor", res.cursor);
      }
      
      if (res.results.length > 6) return;
      res.results.forEach((result) => {
        console.log("interval results", result);
        if (result.Output.print && result.Output.data) {
          addOutput({ type: "output", message: result.Output.data as string });
          toast(
            <pre className="max-h-[269px] overflow-scroll select-none">
              <Ansi>{result.Output.data as string}</Ansi>
            </pre>,
            {
              className: "dark:!bg-black/50 bg-white backdrop-blur",
              duration: 15000,
            }
          );
        }
      });
    }, 2000) as unknown as string;
    
    if (typeof window !== 'undefined') {
      localStorage.setItem("intervalId", intervalId);
    }

    return () => {
      clearInterval(intervalId);
    };
  }, [mounted, activeProcess, addOutput]);

  if (!mounted) {
    return (
      <div className="flex flex-col border h-screen">
        <div className="border-b bg-muted flex justify-between items-center p-2">
          <div className="px-2 text-lg flex items-center">
            <div className="w-[150px] h-[32px] bg-muted-foreground/20 rounded animate-pulse" />
          </div>
          <div className="grow" />
          <div className="flex items-center gap-2 mr-4">
            <div className="w-10 h-10 bg-muted-foreground/20 rounded animate-pulse" />
            <div className="w-20 h-10 bg-muted-foreground/20 rounded animate-pulse" />
          </div>
        </div>
        <div className="flex-1 flex">
          <div className="w-[15%] border-r bg-muted-foreground/10" />
          <div className="flex-1 bg-muted-foreground/5" />
          <div className="w-[5%] border-l bg-muted-foreground/10" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col border h-screen">
      <Guide />
      <TopBar />
      <ResizablePanelGroup direction="horizontal">
        <ResizablePanel
          maxSize={25}
          minSize={15}
          defaultSize={15}
          className="overflow-visible"
        >
          <LeftSidebar />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel>
          <ResizablePanelGroup
            direction="vertical"
            className="transition-all duration-200"
          >
            <ResizablePanel>
              <Main heightPerc={Math.round(consoleSize)} />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel
              ref={consoleRef}
              minSize={5}
              maxSize={50}
              collapsedSize={0}
              defaultSize={0}
              collapsible
              onResize={(current) => {
                setConsoleSize(current);
              }}
            >
              <Output />
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel
          ref={sidebarRef}
          maxSize={50}
          minSize={15}
          defaultSize={5}
          collapsible
        >
          <RightSidebar />
        </ResizablePanel>
      </ResizablePanelGroup>
      
      {/* Visual AO Co-pilot Chat */}
      <CopilotChat />
    </div>
  );
}
