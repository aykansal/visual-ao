import { NextApiRequest, NextApiResponse } from 'next';
import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';

// Initialize OpenAI client
const openai = new OpenAI({
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKey: process.env.GEMINI_API_KEY,
});

interface PlatformFunction {
    name: string;
    description: string;
    parameters: Array<{
        name: string;
        type: string;
        required: boolean;
    }>;
    nodeType: string;
}

interface Platform {
    name: string;
    description: string;
    functions: PlatformFunction[];
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { prompt, platforms } = req.body;

        if (!prompt) {
            return res.status(400).json({ error: 'Prompt is required' });
        }

        if (!platforms || !Array.isArray(platforms)) {
            return res.status(400).json({ error: 'Platforms array is required' });
        }

        // Read platform definitions
        const platformDefinitions: Platform[] = [];
        const platformsDir = path.join(process.cwd(), 'src', 'platforms');

        for (const platformName of platforms) {
            try {
                const platformPath = path.join(platformsDir, `${platformName.toLowerCase()}.json`);
                if (fs.existsSync(platformPath)) {
                    const platformData = JSON.parse(fs.readFileSync(platformPath, 'utf8'));
                    platformDefinitions.push(platformData);
                }
            } catch (error) {
                console.error(`Error reading platform ${platformName}:`, error);
            }
        }

        if (platformDefinitions.length === 0) {
            return res.status(400).json({ error: 'No valid platforms found' });
        }

        // Construct system prompt
        const systemPrompt = `You are an AI assistant that helps users create workflow diagrams using ReactFlow nodes and edges. Your task is to interpret user requests and generate the appropriate nodes and edges to represent their desired workflow.

Available Platforms and Functions:
${platformDefinitions.map(platform => `
Platform: ${platform.name}
Description: ${platform.description}
Functions:
${platform.functions.map(func => `  - ${func.name}: ${func.description}
    Parameters: ${func.parameters.map(p => `${p.name} (${p.type}${p.required ? ', required' : ', optional'})`).join(', ')}
    Creates node type: ${func.nodeType}`).join('\n')}
`).join('\n')}

Available Node Types:
- token: Creates a new token with specified parameters
- handler: Handles incoming messages with custom actions
- conditional: Executes different actions based on conditions
- loop: Creates loops for repeated actions
- send-message: Sends messages or performs airdrops
- codeblock: Custom code execution

When creating workflows:
1. Always start with a "start" node (this is automatically present)
2. Connect nodes in logical order using edges
3. Use appropriate node types based on the user's requirements
4. Generate realistic node IDs (e.g., "token-1", "handler-1", etc.)
5. Position nodes in a logical flow from left to right
6. Each node should have appropriate data fields based on its type

Return your response as a JSON object with "nodes" and "edges" arrays that can be directly used in ReactFlow.`;

        // Define the tool for OpenAI function calling
        const tools = [
            {
                type: "function" as const,
                function: {
                    name: "generate_workflow_nodes",
                    description: "Generate ReactFlow nodes and edges for a workflow based on user requirements",
                    parameters: {
                        type: "object",
                        properties: {
                            nodes: {
                                type: "array",
                                description: "Array of ReactFlow nodes",
                                items: {
                                    type: "object",
                                    properties: {
                                        id: { type: "string", description: "Unique identifier for the node" },
                                        type: { type: "string", description: "Type of the node (token, handler, conditional, loop, send-message, codeblock)" },
                                        position: {
                                            type: "object",
                                            properties: {
                                                x: { type: "number" },
                                                y: { type: "number" }
                                            },
                                            required: ["x", "y"]
                                        },
                                        data: {
                                            type: "object",
                                            description: "Node-specific data and configuration",
                                            additionalProperties: true
                                        }
                                    },
                                    required: ["id", "type", "position", "data"]
                                }
                            },
                            edges: {
                                type: "array",
                                description: "Array of ReactFlow edges connecting the nodes",
                                items: {
                                    type: "object",
                                    properties: {
                                        id: { type: "string", description: "Unique identifier for the edge" },
                                        source: { type: "string", description: "ID of the source node" },
                                        target: { type: "string", description: "ID of the target node" },
                                        type: { type: "string", description: "Type of edge (default, dashed, message, etc.)" }
                                    },
                                    required: ["id", "source", "target", "type"]
                                }
                            }
                        },
                        required: ["nodes", "edges"]
                    }
                }
            }
        ];

        // Make OpenAI API call
        const completion = await openai.chat.completions.create({
            model: "gemini-2.5-flash",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: prompt }
            ],
            tools,
            tool_choice: { type: "function", function: { name: "generate_workflow_nodes" } }
        });

        const toolCall = completion.choices[0]?.message?.tool_calls?.[0];

        if (!toolCall || toolCall.function.name !== "generate_workflow_nodes") {
            return res.status(500).json({ error: 'Failed to generate workflow' });
        }

        try {
            const workflowData = JSON.parse(toolCall.function.arguments);

            // Validate the response structure
            if (!workflowData.nodes || !Array.isArray(workflowData.nodes) ||
                !workflowData.edges || !Array.isArray(workflowData.edges)) {
                throw new Error('Invalid workflow structure');
            }

            // Add attachable property to nodes (required by the system)
            workflowData.nodes = workflowData.nodes.map((node: any) => ({
                ...node,
                data: {
                    ...node.data,
                    attachable: true
                }
            }));

            return res.status(200).json({
                success: true,
                workflow: workflowData,
                message: "Workflow generated successfully"
            });

        } catch (parseError) {
            console.error('Error parsing OpenAI response:', parseError);
            return res.status(500).json({ error: 'Failed to parse workflow data' });
        }

    } catch (error) {
        console.error('Error in copilot API:', error);
        return res.status(500).json({
            error: 'Internal server error',
            details: error instanceof Error ? error.message : 'Unknown error'
        });
    }
}
