import { Suspense } from "react";
import CallRoom from "@/components/CallRoom";

async function CallRoomFromParams({ params }: { params: Promise<{ roomId: string }> }) {
    const { roomId } = await params;
    return <CallRoom roomId={roomId}/>;
}

export default function CallPage({ params }: { params: Promise<{ roomId: string }> }) {
    return <Suspense fallback={<main className="min-h-screen bg-background p-8 text-muted-foreground">Opening call...</main>}><CallRoomFromParams params={params}/></Suspense>;
}
