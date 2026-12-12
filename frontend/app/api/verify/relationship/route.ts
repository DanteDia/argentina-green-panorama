import { NextRequest, NextResponse } from "next/server";
import { verifyRelationship, DEFAULT_MAP_ID } from "@/lib/genlayer";
import { pausedAnswer } from "@/lib/paused";

export async function POST(request: NextRequest) {
  const paused = pausedAnswer();
  if (paused) return paused;

  try {
    const { edgeId, nodeAName, nodeALink, nodeBName, nodeBLink, relationshipType } =
      await request.json();

    if (!edgeId || !nodeAName || !nodeBName) {
      return NextResponse.json({ error: "edgeId, nodeAName, and nodeBName are required" }, { status: 400 });
    }

    const txHash = await verifyRelationship(
      DEFAULT_MAP_ID,
      edgeId,
      nodeAName,
      nodeALink || "",
      nodeBName,
      nodeBLink || "",
      relationshipType || "",
    );

    return NextResponse.json({ txHash, status: "submitted" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
