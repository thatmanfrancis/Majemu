import { addCoin, currentNetwork, currentVisitor, identifyVisitor, readBoard, takeCoin } from "@/lib/community";

export const runtime = "nodejs";

type Context = { params: Promise<{ ideaId: string }> };

export async function POST(_request: Request, { params }: Context) {
  const { status, ...answer } = await addCoin((await params).ideaId, { visitorId: await identifyVisitor(), networkHash: await currentNetwork() });
  return Response.json(answer, { status });
}

export async function DELETE(_request: Request, { params }: Context) {
  const visitorId = await currentVisitor();
  return Response.json({ board: visitorId ? await takeCoin((await params).ideaId, visitorId) : await readBoard(null) });
}
