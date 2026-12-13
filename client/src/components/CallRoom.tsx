"use client";

import type { FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { API, useAuth } from "@/lib/AuthContext";
import { auth } from "@/lib/firebase";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Check, Copy, FileUp, Hand, Languages, LockKeyhole, MessageCircle, Mic, MicOff,
  MonitorUp, Phone, PhoneOff, Settings2, Users, Video, VideoOff, X,
} from "lucide-react";

interface RoomInfo {
  roomId: string; host: string; locked: boolean; ended: boolean; maxParticipants: number;
  allowChat: boolean; allowScreenShare: boolean; cohosts: string[];
}
interface Participant {
  peerId: string; userId: string; name: string; role: string; muted: boolean; cameraOff: boolean;
  handRaised: boolean; stream?: MediaStream | null; connection?: string;
}
interface ChatMessage { id: string; peerId: string; name: string; text: string; sentAt: number; file?: { name: string; data: string } | null; }
interface PeerSignal { type?: string; sdp?: string; candidate?: RTCIceCandidateInit; }
interface CallWireMessage {
  type: string;
  roomId?: string;
  peerId?: string;
  role?: string;
  muted?: boolean;
  cameraOff?: boolean;
  handRaised?: boolean;
  participants?: Participant[];
  iceServers?: RTCIceServer[];
  participant?: Participant;
  from?: string;
  signal?: PeerSignal;
  reason?: string;
  allowChat?: boolean;
  allowScreenShare?: boolean;
  locked?: boolean;
  id?: string;
  name?: string;
  text?: string;
  sentAt?: number;
  file?: { name: string; data: string } | null;
}

const iceServers: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
];
const translationLanguages: Array<[string, string]> = [
  ["en", "English"], ["hi", "Hindi"], ["bn", "Bengali"], ["ta", "Tamil"], ["te", "Telugu"],
  ["ur", "Urdu"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["pt", "Portuguese"],
  ["ar", "Arabic"], ["zh", "Chinese"], ["ja", "Japanese"], ["ko", "Korean"], ["ru", "Russian"],
  ["it", "Italian"], ["tr", "Turkish"], ["id", "Indonesian"], ["sw", "Swahili"], ["nl", "Dutch"],
];

function VideoTile({ name, role, stream, muted, cameraOff, handRaised, self = false, quality }: {
  name: string; role: string; stream?: MediaStream | null; muted: boolean; cameraOff: boolean; handRaised: boolean; self?: boolean; quality?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => { if (videoRef.current) videoRef.current.srcObject = stream || null; }, [stream]);
  useEffect(() => {
    const audioContext = stream && stream.getAudioTracks().length ? new AudioContext() : null;
    if (!audioContext || !stream) return;
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.frequencyBinCount);
    const interval = window.setInterval(() => {
      analyser.getByteFrequencyData(samples);
      const energy = samples.reduce((total, sample) => total + sample, 0) / samples.length;
      setSpeaking(energy > 17 && !muted);
    }, 180);
    return () => { window.clearInterval(interval); void audioContext.close(); };
  }, [muted, stream]);

  return <article className={`relative aspect-video min-h-36 overflow-hidden rounded-2xl bg-zinc-950 ring-1 transition ${speaking ? "ring-2 ring-emerald-400" : "ring-white/10"}`}>
    {stream && !cameraOff ? <video ref={videoRef} autoPlay playsInline muted={self} className={`size-full object-cover ${self ? "scale-x-[-1]" : ""}`} /> : <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-zinc-800 to-zinc-950"><Avatar className="size-16 ring-2 ring-white/15"><AvatarFallback className="bg-primary text-2xl font-semibold text-primary-foreground">{name?.[0]?.toUpperCase() || "?"}</AvatarFallback></Avatar><span className="text-sm text-white/55">{cameraOff ? "Camera off" : "Connecting video…"}</span></div>}
    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-8 text-white"><div className="flex min-w-0 items-center gap-2"><span className="truncate text-sm font-medium">{self ? `${name} (you)` : name}</span>{role !== "participant" && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] capitalize">{role}</span>}{handRaised && <Hand className="size-4 text-amber-300"/>}</div><div className="flex items-center gap-2"><span className="text-[10px] text-white/60">{quality}</span>{muted ? <MicOff className="size-4 text-rose-300"/> : <Mic className="size-4"/>}</div></div>
  </article>;
}

function formatCallTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function CallRoom({ roomId }: { roomId: string }) {
  const { user, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const inviteKey = searchParams.get("key") || "";
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [roomError, setRoomError] = useState("");
  const displayedRoomError = roomError || (!inviteKey ? "This invite link is missing its private room key." : "");
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(false);
  const [callStatus, setCallStatus] = useState("Waiting to join");
  const [role, setRole] = useState("participant");
  const [peers, setPeers] = useState<Participant[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [frontCamera, setFrontCamera] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState("");
  const [chatLanguage, setChatLanguage] = useState("en");
  const [chatTranslations, setChatTranslations] = useState<Record<string, string>>({});
  const [translatedMessages, setTranslatedMessages] = useState<Record<string, boolean>>({});
  const [translationErrors, setTranslationErrors] = useState<Record<string, string>>({});
  const [translatingMessageIds, setTranslatingMessageIds] = useState<Record<string, boolean>>({});
  const [copyDone, setCopyDone] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [quality, setQuality] = useState("Connecting");
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState("");
  const [micId, setMicId] = useState("");
  const [allowChat, setAllowChat] = useState(true);
  const [allowScreenShare, setAllowScreenShare] = useState(true);

  const socketRef = useRef<WebSocket | null>(null);
  const peerConnectionsRef = useRef(new Map<string, RTCPeerConnection>());
  const iceServersRef = useRef<RTCIceServer[]>(iceServers);
  const pendingCandidatesRef = useRef(new Map<string, RTCIceCandidateInit[]>());
  const localStreamRef = useRef<MediaStream | null>(null);
  const selfPeerIdRef = useRef("");
  const joinedRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const intentionalLeaveRef = useRef(false);
  const connectSocketRef = useRef<() => void>(() => {});
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatLanguageRef = useRef("en");

  useEffect(() => {
    const browserLanguage = navigator.language.split("-")[0].toLowerCase();
    let savedLanguage = "";
    try { savedLanguage = localStorage.getItem("youtube-comment-language") || ""; } catch { /* Browser storage may be disabled. */ }
    const initialLanguage = translationLanguages.some(([code]) => code === savedLanguage)
      ? savedLanguage
      : translationLanguages.some(([code]) => code === browserLanguage) ? browserLanguage : "en";
    chatLanguageRef.current = initialLanguage;
    queueMicrotask(() => setChatLanguage(initialLanguage));
  }, []);

  useEffect(() => {
    if (!inviteKey || authLoading || !user?._id) return;
    API.get(`/api/calls/${roomId}`, { headers: { "X-Call-Invite-Key": inviteKey } })
      .then((response) => {
        const loadedRoom: RoomInfo = response.data.room;
        setRoom(loadedRoom);
        setAllowChat(loadedRoom.allowChat);
        setAllowScreenShare(loadedRoom.allowScreenShare);
      })
      .catch((error) => setRoomError(error.response?.data?.message || "This call invite is no longer available."));
  }, [authLoading, inviteKey, roomId, user?._id]);

  const send = useCallback((payload: Record<string, unknown>) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  }, []);

  const updateParticipant = useCallback((peerId: string, changes: Partial<Participant>) => {
    setPeers((previous) => previous.map((participant) => participant.peerId === peerId ? { ...participant, ...changes } : participant));
  }, []);

  const leaveCall = useCallback(() => {
    intentionalLeaveRef.current = true;
    joinedRef.current = false;
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    socketRef.current?.close();
    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
    pendingCandidatesRef.current.clear();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setJoined(false);
    setCallStatus("Call ended");
    window.setTimeout(() => router.push("/"), 1400);
  }, [router]);

  const createPeerConnection = useCallback((participant: Participant) => {
    const existing = peerConnectionsRef.current.get(participant.peerId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current, bundlePolicy: "max-bundle" });
    localStreamRef.current?.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current!));
    pc.onicecandidate = (event) => { if (event.candidate) send({ type: "signal", to: participant.peerId, signal: { candidate: event.candidate.toJSON() } }); };
    pc.ontrack = (event) => {
      const stream = event.streams[0] || new MediaStream([event.track]);
      updateParticipant(participant.peerId, { stream });
    };
    pc.onconnectionstatechange = () => updateParticipant(participant.peerId, { connection: pc.connectionState });
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === "failed" && selfPeerIdRef.current.localeCompare(participant.peerId) < 0 && pc.signalingState === "stable") {
        void (async () => {
          try {
            const offer = await pc.createOffer({ iceRestart: true });
            await pc.setLocalDescription(offer);
            send({ type: "signal", to: participant.peerId, signal: { type: offer.type, sdp: offer.sdp } });
          } catch (error) { console.error("Call ICE restart failed:", error); }
        })();
      }
    };
    peerConnectionsRef.current.set(participant.peerId, pc);
    return pc;
  }, [send, updateParticipant]);

  const createOffer = useCallback(async (participant: Participant) => {
    try {
      const pc = createPeerConnection(participant);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      send({ type: "signal", to: participant.peerId, signal: { type: offer.type, sdp: offer.sdp } });
    } catch (error) { console.error("Could not start peer connection:", error); }
  }, [createPeerConnection, send]);

  const handleSignal = useCallback(async (peerId: string, signal: PeerSignal) => {
    try {
      let pc = peerConnectionsRef.current.get(peerId);
      if (!pc) {
        const participant = peers.find((item) => item.peerId === peerId) || {
          peerId, userId: "", name: "Participant", role: "participant", muted: false, cameraOff: false, handRaised: false,
        };
        pc = createPeerConnection(participant);
      }
      if (signal.type && signal.sdp) {
        await pc.setRemoteDescription({ type: signal.type as RTCSdpType, sdp: signal.sdp });
        const queuedCandidates = pendingCandidatesRef.current.get(peerId) || [];
        pendingCandidatesRef.current.delete(peerId);
        for (const candidate of queuedCandidates) await pc.addIceCandidate(candidate);
        if (signal.type === "offer") {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          send({ type: "signal", to: peerId, signal: { type: answer.type, sdp: answer.sdp } });
        }
      } else if (signal.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate);
        else pendingCandidatesRef.current.set(peerId, [...(pendingCandidatesRef.current.get(peerId) || []), signal.candidate]);
      }
    } catch (error) { console.error("Call negotiation failed:", error); }
  }, [createPeerConnection, peers, send]);

  const connectSocket = useCallback(() => {
    if (!user?._id || !joinedRef.current || intentionalLeaveRef.current) return;
    const backend = new URL(process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000");
    const scheme = backend.protocol === "https:" ? "wss:" : "ws:";
    const deviceId = localStorage.getItem("youutube-device-id") || "";
    const socket = new WebSocket(`${scheme}//${backend.host}/ws/calls/${encodeURIComponent(roomId)}?deviceId=${encodeURIComponent(deviceId)}`);
    socketRef.current = socket;
    socket.onopen = async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken) { socket.close(1008, "Sign in to join this call"); return; }
        socket.send(JSON.stringify({ type: "join", idToken, inviteKey }));
      } catch (error) {
        console.error("Could not verify call sign-in:", error);
        socket.close(1011, "Unable to verify sign-in");
      }
    };
    socket.onmessage = (event) => {
      let message: CallWireMessage;
      try { message = JSON.parse(event.data as string) as CallWireMessage; } catch { return; }
      if (message.type === "joined") {
        selfPeerIdRef.current = message.peerId || "";
        iceServersRef.current = message.iceServers?.length ? message.iceServers : iceServers;
        setRole(message.role || "participant");
        setAllowChat(Boolean(message.allowChat));
        setAllowScreenShare(Boolean(message.allowScreenShare));
        setPeers((previous) => {
          const existing = new Map(previous.map((item) => [item.peerId, item]));
          return (message.participants || []).map((participant) => ({ ...participant, stream: existing.get(participant.peerId)?.stream || null }));
        });
        setCallStatus("Connected");
      } else if (message.type === "join-rejected") {
        setCallStatus(message.reason || "Unable to join");
        setRoomError(message.reason || "Unable to join this call.");
        intentionalLeaveRef.current = true;
        joinedRef.current = false;
        setJoined(false);
      } else if (message.type === "participant-joined") {
        if (!message.participant) return;
        const participant: Participant = { ...message.participant, stream: null, connection: "connecting" };
        setPeers((previous) => previous.some((item) => item.peerId === participant.peerId) ? previous : [...previous, participant]);
        void createOffer(participant);
      } else if (message.type === "participant-left") {
        if (!message.peerId) return;
        peerConnectionsRef.current.get(message.peerId)?.close();
        peerConnectionsRef.current.delete(message.peerId);
        pendingCandidatesRef.current.delete(message.peerId);
        setPeers((previous) => previous.filter((item) => item.peerId !== message.peerId));
      } else if (message.type === "signal") {
        if (message.from && message.signal) void handleSignal(message.from, message.signal);
      } else if (message.type === "participant-state") {
        if (!message.peerId) return;
        updateParticipant(message.peerId, { muted: message.muted, cameraOff: message.cameraOff, handRaised: message.handRaised });
      } else if (message.type === "chat") {
        if (message.id && message.peerId && message.name && typeof message.sentAt === "number") {
          setChat((previous) => [...previous.slice(-99), message as ChatMessage]);
        }
      } else if (message.type === "room-update") {
        const locked = message.locked;
        if (typeof locked === "boolean") setRoom((previous) => previous ? { ...previous, locked } : previous);
        if (typeof message.allowChat === "boolean") setAllowChat(message.allowChat);
        if (typeof message.allowScreenShare === "boolean") setAllowScreenShare(message.allowScreenShare);
      } else if (message.type === "role-update") {
        if (message.peerId === selfPeerIdRef.current && message.role) setRole(message.role);
        else if (message.peerId && message.role) updateParticipant(message.peerId, { role: message.role });
      } else if (message.type === "force-mute") {
        localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !message.muted; });
        setMuted(Boolean(message.muted));
      } else if (message.type === "removed") {
        setRoomError(message.reason || "You were removed from the call.");
        leaveCall();
      } else if (message.type === "room-ended") {
        setRoomError("The host ended this call.");
        leaveCall();
      }
    };
    socket.onclose = (event) => {
      if (event.code === 1008) {
        intentionalLeaveRef.current = true;
        joinedRef.current = false;
        setJoined(false);
        setRoomError(event.reason || "Your sign-in or invite could not be verified.");
        return;
      }
      if (!intentionalLeaveRef.current && joinedRef.current) {
        setCallStatus("Connection interrupted — reconnecting…");
        peerConnectionsRef.current.forEach((pc) => pc.close());
        peerConnectionsRef.current.clear();
        pendingCandidatesRef.current.clear();
        setPeers((previous) => previous.map((participant) => ({ ...participant, stream: null, connection: "reconnecting" })));
        reconnectTimerRef.current = window.setTimeout(() => connectSocketRef.current(), 1800);
      }
    };
    socket.onerror = () => setCallStatus("Connecting…");
  }, [createOffer, handleSignal, inviteKey, leaveCall, roomId, updateParticipant, user?._id]);

  useEffect(() => { connectSocketRef.current = connectSocket; }, [connectSocket]);

  useEffect(() => () => {
    intentionalLeaveRef.current = true;
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    socketRef.current?.close();
    peerConnectionsRef.current.forEach((pc) => pc.close());
    pendingCandidatesRef.current.clear();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (!joined) return;
    const timer = window.setInterval(() => setCallSeconds((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [joined]);

  useEffect(() => {
    if (!joined) return;
    const timer = window.setInterval(async () => {
      let worstLoss = 0;
      for (const pc of peerConnectionsRef.current.values()) {
        try {
          const stats = await pc.getStats();
          stats.forEach((report) => {
            if (report.type === "inbound-rtp" && report.kind === "video") {
              const total = (report.packetsReceived || 0) + (report.packetsLost || 0);
              if (total) worstLoss = Math.max(worstLoss, (report.packetsLost || 0) / total);
            }
          });
          for (const sender of pc.getSenders()) {
            if (sender.track?.kind !== "video") continue;
            const params = sender.getParameters();
            if (!params.encodings?.length) params.encodings = [{}];
            params.encodings[0].maxBitrate = worstLoss > 0.08 ? 380_000 : 1_200_000;
            await sender.setParameters(params).catch(() => {});
          }
        } catch { /* Stats can be unavailable while a peer is reconnecting. */ }
      }
      setQuality(worstLoss > 0.08 ? "Weak connection" : peerConnectionsRef.current.size ? "Good connection" : "Waiting for others");
    }, 7000);
    return () => window.clearInterval(timer);
  }, [joined]);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chat]);

  async function joinCall() {
    if (!user?._id) { window.dispatchEvent(new Event("youtube:sign-in")); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setRoomError("This browser does not support camera and microphone access."); return; }
    setJoining(true);
    setRoomError("");
    try {
      await API.post(`/api/calls/${roomId}/join`, { inviteKey });
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(micId ? { deviceId: { exact: micId } } : {}) },
        video: { facingMode: frontCamera ? "user" : "environment", ...(cameraId ? { deviceId: { exact: cameraId } } : {}), width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      stream.getAudioTracks().forEach((track) => { track.enabled = !muted; });
      stream.getVideoTracks().forEach((track) => { track.enabled = !cameraOff; });
      localStreamRef.current = stream;
      setLocalStream(stream);
      setCameraDevices((await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === "videoinput"));
      setMicDevices((await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === "audioinput"));
      intentionalLeaveRef.current = false;
      joinedRef.current = true;
      setJoined(true);
      setCallStatus("Connecting…");
      connectSocketRef.current();
    } catch (error: unknown) {
      console.error("Could not join call:", error);
      const errorName = error instanceof DOMException ? error.name : "";
      const responseMessage = typeof error === "object" && error !== null && "response" in error
        ? (error as { response?: { data?: { message?: string } } }).response?.data?.message
        : undefined;
      if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") setRoomError("Camera or microphone permission was denied. Allow access in your browser and try again.");
      else setRoomError(responseMessage || "Unable to join. Check your camera, microphone, and connection.");
    } finally { setJoining(false); }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyDone(true);
      window.setTimeout(() => setCopyDone(false), 1800);
    } catch { setRoomError("Couldn’t copy the invite. Copy the address bar link instead."); }
  }

  function toggleMute() {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
    setMuted(next);
    send({ type: "participant-state", muted: next });
  }

  function toggleCamera() {
    const next = !cameraOff;
    localStreamRef.current?.getVideoTracks().forEach((track) => { track.enabled = !next; });
    setCameraOff(next);
    send({ type: "participant-state", cameraOff: next });
  }

  function toggleHand() {
    const next = !handRaised;
    setHandRaised(next);
    send({ type: "participant-state", handRaised: next });
  }

  async function switchCamera(deviceId?: string) {
    if (!localStreamRef.current) return;
    try {
      const constraints: MediaTrackConstraints = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: frontCamera ? "environment" : "user" };
      const nextStream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
      const nextTrack = nextStream.getVideoTracks()[0];
      if (!nextTrack) return;
      for (const pc of peerConnectionsRef.current.values()) {
        const sender = pc.getSenders().find((item) => item.track?.kind === "video");
        if (sender) await sender.replaceTrack(nextTrack);
      }
      localStreamRef.current.getVideoTracks().forEach((track) => track.stop());
      const updated = new MediaStream([...localStreamRef.current.getAudioTracks(), nextTrack]);
      localStreamRef.current = updated;
      setLocalStream(updated);
      if (deviceId) setCameraId(deviceId); else setFrontCamera((value) => !value);
    } catch (error) { console.error("Camera switch failed:", error); setRoomError("Could not switch camera. Check device permissions and try again."); }
  }

  async function switchMicrophone(deviceId: string) {
    if (!localStreamRef.current) return;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: deviceId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      const nextTrack = nextStream.getAudioTracks()[0];
      for (const pc of peerConnectionsRef.current.values()) {
        const sender = pc.getSenders().find((item) => item.track?.kind === "audio");
        if (sender) await sender.replaceTrack(nextTrack);
      }
      localStreamRef.current.getAudioTracks().forEach((track) => track.stop());
      const updated = new MediaStream([...localStreamRef.current.getVideoTracks(), nextTrack]);
      localStreamRef.current = updated;
      setLocalStream(updated);
      setMicId(deviceId);
    } catch (error) { console.error("Microphone switch failed:", error); setRoomError("Could not switch microphone. Check device permissions and try again."); }
  }

  async function shareScreen() {
    if (!allowScreenShare || !localStreamRef.current) return;
    try {
      if (screenSharing) {
        await switchCamera(cameraId || undefined);
        setScreenSharing(false);
        return;
      }
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = display.getVideoTracks()[0];
      for (const pc of peerConnectionsRef.current.values()) {
        const sender = pc.getSenders().find((item) => item.track?.kind === "video");
        if (sender) await sender.replaceTrack(track);
      }
      localStreamRef.current.getVideoTracks().forEach((camera) => { camera.enabled = false; });
      const updated = new MediaStream([...localStreamRef.current.getAudioTracks(), track]);
      localStreamRef.current = updated;
      setLocalStream(updated);
      setScreenSharing(true);
      track.onended = () => { void switchCamera(cameraId || undefined); setScreenSharing(false); };
    } catch (error) { console.error("Screen share could not start:", error); setRoomError("Screen sharing was cancelled or is unavailable in this browser."); }
  }

  async function sendChat(event?: FormEvent<HTMLFormElement>, file?: File) {
    event?.preventDefault();
    if (!allowChat) return;
    let encodedFile: { name: string; data: string } | undefined;
    if (file) {
      if (file.size > 450 * 1024) { setRoomError("In-call file sharing is limited to 450 KB per file."); return; }
      encodedFile = { name: file.name, data: await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      }) };
    }
    if (!chatText.trim() && !encodedFile) return;
    send({ type: "chat", text: chatText.trim(), file: encodedFile });
    setChatText("");
  }

  async function translateMessage(message: ChatMessage) {
    if (!message.text) return;
    if (chatTranslations[message.id]) {
      setTranslatedMessages((previous) => ({ ...previous, [message.id]: !previous[message.id] }));
      return;
    }
    setTranslatingMessageIds((previous) => ({ ...previous, [message.id]: true }));
    setTranslationErrors((previous) => ({ ...previous, [message.id]: "" }));
    const targetLanguage = chatLanguageRef.current;
    try {
      const response = await API.post("/api/comment/translate-text", { text: message.text, targetLanguage });
      if (chatLanguageRef.current !== targetLanguage) return;
      setChatTranslations((previous) => ({ ...previous, [message.id]: response.data.translatedText }));
      setTranslatedMessages((previous) => ({ ...previous, [message.id]: true }));
    } catch (error) {
      if (chatLanguageRef.current !== targetLanguage) return;
      const response = (error as { response?: { data?: { message?: string } } }).response;
      setTranslationErrors((previous) => ({ ...previous, [message.id]: response?.data?.message || "Translation failed. The original message is unchanged." }));
    } finally {
      setTranslatingMessageIds((previous) => ({ ...previous, [message.id]: false }));
    }
  }

  function hostAction(action: string, peerId?: string, value?: boolean) {
    send({ type: "host-action", action, peerId, value });
  }

  const isHost = role === "host";
  const shownPeers = peers;

  if (authLoading) return <main className="grid min-h-[calc(100dvh-4rem)] place-items-center bg-background text-muted-foreground">Restoring your account…</main>;
  if (!user) return <main className="grid min-h-[calc(100dvh-4rem)] place-items-center bg-background p-5 text-center"><div><h1 className="text-2xl font-bold">Sign in to join</h1><p className="mt-2 text-sm text-muted-foreground">This private call requires a signed-in account.</p><Button className="mt-5 rounded-full" onClick={() => window.dispatchEvent(new Event("youtube:sign-in"))}>Continue with Google</Button></div></main>;
  if (displayedRoomError && !room && !joining) return <main className="grid min-h-[calc(100dvh-4rem)] place-items-center bg-background p-5 text-center"><div className="max-w-md"><div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive"><LockKeyhole className="size-6"/></div><h1 className="text-2xl font-bold">Can’t open this call</h1><p className="mt-2 text-sm text-muted-foreground">{displayedRoomError}</p><Button variant="outline" className="mt-5 rounded-full" onClick={() => router.push("/")}>Back to videos</Button></div></main>;

  return <main className="min-h-[calc(100dvh-4rem)] bg-zinc-950 px-3 py-4 text-white sm:px-5 md:ml-56">
    <div className="mx-auto max-w-[1600px]">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-zinc-900 px-4 py-3">
        <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-red-600"><Video className="size-5"/></span><div><h1 className="font-semibold">Community call</h1><p className="text-xs text-white/55">{joined ? `${formatCallTime(callSeconds)} · ${callStatus}` : callStatus}</p></div></div>
        <div className="flex items-center gap-2"><span className={`hidden rounded-full px-2.5 py-1 text-xs sm:inline ${quality === "Weak connection" ? "bg-amber-500/15 text-amber-200" : "bg-white/5 text-white/65"}`}>{quality}</span><Button variant="outline" onClick={copyInvite} className="h-9 rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10">{copyDone ? <Check/> : <Copy/>}{copyDone ? "Copied" : "Invite"}</Button><span className="rounded-full bg-white/5 px-3 py-2 text-xs text-white/70"><Users className="mr-1 inline size-4"/>{joined ? peers.length + 1 : 0}/{room?.maxParticipants || 4}</span></div>
      </header>

      {roomError && <div role="alert" className="mb-3 flex items-center justify-between rounded-xl border border-rose-400/20 bg-rose-950/50 px-4 py-3 text-sm text-rose-100"><span>{roomError}</span><button onClick={() => setRoomError("")} aria-label="Dismiss" className="ml-3"><X className="size-4"/></button></div>}

      {!joined ? <section className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-zinc-900 p-5 sm:p-8">
        <div className="grid gap-6 md:grid-cols-[1fr_260px]">
          <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/50">Private room · up to {room?.maxParticipants || 4} people</p><h2 className="mt-2 text-2xl font-bold">Ready to join?</h2><p className="mt-2 text-sm leading-6 text-white/60">Your camera and microphone stay on your device and connect directly to other participants.</p>
            <div className="mt-6 flex flex-wrap gap-2"><Button onClick={toggleMute} variant="outline" className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10">{muted ? <MicOff/> : <Mic/>}{muted ? "Unmute" : "Mute"}</Button><Button onClick={toggleCamera} variant="outline" className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10">{cameraOff ? <VideoOff/> : <Video/>}{cameraOff ? "Camera on" : "Camera off"}</Button><Button disabled={!localStream} onClick={() => void switchCamera()} variant="outline" className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10">Switch camera</Button></div>
            <Button disabled={!room || joining} onClick={() => void joinCall()} className="mt-6 h-11 w-full rounded-full sm:w-auto sm:px-8">{joining ? "Joining…" : "Join call"}</Button>
          </div>
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-zinc-950">
            {localStream && !cameraOff ? <video autoPlay playsInline muted ref={(element) => { if (element) element.srcObject = localStream; }} className="size-full scale-x-[-1] object-cover"/> : <div className="flex size-full items-center justify-center"><Avatar className="size-16"><AvatarImage src={user.image || ""}/><AvatarFallback>{user.name?.[0] || "Y"}</AvatarFallback></Avatar></div>}
            <div className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs">{user.name || "You"}</div>
          </div>
        </div>
      </section> : <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <section className={`grid gap-3 ${shownPeers.length === 0 ? "grid-cols-1" : shownPeers.length < 3 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2"}`}>
            <VideoTile name={user.name || "You"} role={role} stream={localStream} muted={muted} cameraOff={cameraOff} handRaised={handRaised} self quality="Local"/>
            {shownPeers.map((participant) => <VideoTile key={participant.peerId} name={participant.name} role={participant.role} stream={participant.stream} muted={participant.muted} cameraOff={participant.cameraOff} handRaised={participant.handRaised} quality={participant.connection === "connected" ? "Connected" : participant.connection || "Connecting"}/>) }
            {shownPeers.length === 0 && <div className="flex aspect-video flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-zinc-900/70 text-center"><div className="flex size-12 items-center justify-center rounded-full bg-white/5"><Users className="size-5 text-white/55"/></div><p className="mt-3 font-medium">You’re the first one here</p><p className="mt-1 text-sm text-white/50">Share the invite link to bring people in.</p></div>}
          </section>
          <div className="sticky bottom-2 z-20 mx-auto mt-4 flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/10 bg-zinc-900/95 p-2 shadow-2xl backdrop-blur">
            <Button aria-label={muted ? "Unmute microphone" : "Mute microphone"} onClick={toggleMute} variant="ghost" className={`size-11 rounded-full text-white hover:bg-white/10 ${muted ? "bg-rose-500/20 text-rose-200" : ""}`}>{muted ? <MicOff/> : <Mic/>}</Button>
            <Button aria-label={cameraOff ? "Turn camera on" : "Turn camera off"} onClick={toggleCamera} variant="ghost" className={`size-11 rounded-full text-white hover:bg-white/10 ${cameraOff ? "bg-rose-500/20 text-rose-200" : ""}`}>{cameraOff ? <VideoOff/> : <Video/>}</Button>
            <Button aria-label="Switch camera" onClick={() => void switchCamera()} variant="ghost" className="hidden size-11 rounded-full text-white hover:bg-white/10 sm:inline-flex"><Settings2/></Button>
            <Button aria-label={screenSharing ? "Stop sharing screen" : "Share screen"} disabled={!allowScreenShare} onClick={() => void shareScreen()} variant="ghost" className={`size-11 rounded-full text-white hover:bg-white/10 disabled:opacity-30 ${screenSharing ? "bg-emerald-500/20 text-emerald-200" : ""}`}><MonitorUp/></Button>
            <Button aria-label={handRaised ? "Lower hand" : "Raise hand"} onClick={toggleHand} variant="ghost" className={`size-11 rounded-full text-white hover:bg-white/10 ${handRaised ? "bg-amber-500/20 text-amber-200" : ""}`}><Hand/></Button>
            <Button aria-label="Open chat" onClick={() => { setChatOpen((value) => !value); setParticipantsOpen(false); }} variant="ghost" className="size-11 rounded-full text-white hover:bg-white/10"><MessageCircle/></Button>
            <Button aria-label="Show participants" onClick={() => { setParticipantsOpen((value) => !value); setChatOpen(false); }} variant="ghost" className="size-11 rounded-full text-white hover:bg-white/10"><Users/></Button>
            <Button aria-label={isHost ? "End call for everyone" : "Leave call"} onClick={() => isHost ? hostAction("end-room") : leaveCall()} className="size-11 rounded-full bg-rose-600 text-white hover:bg-rose-500">{isHost ? <PhoneOff/> : <Phone/>}</Button>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:hidden">
            {cameraDevices.length > 1 && <select aria-label="Camera device" value={cameraId} onChange={(event) => void switchCamera(event.target.value)} className="max-w-36 rounded-lg border border-white/10 bg-zinc-900 px-2 py-2 text-xs">{cameraDevices.map((device,index)=><option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index+1}`}</option>)}</select>}
            {micDevices.length > 1 && <select aria-label="Microphone device" value={micId} onChange={(event) => void switchMicrophone(event.target.value)} className="max-w-36 rounded-lg border border-white/10 bg-zinc-900 px-2 py-2 text-xs">{micDevices.map((device,index)=><option key={device.deviceId} value={device.deviceId}>{device.label || `Mic ${index+1}`}</option>)}</select>}
          </div>
        </div>

        {(chatOpen || participantsOpen) && <aside className="flex max-h-[70dvh] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-9rem)]">
          <header className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3"><div className="flex min-w-0 items-center gap-2 font-semibold">{chatOpen ? <><MessageCircle className="size-4 shrink-0"/>In-call chat</> : <><Users className="size-4 shrink-0"/>People ({peers.length+1})</>}</div><div className="flex items-center gap-2">{chatOpen && <label className="sr-only" htmlFor="call-translation-language">Translate messages into</label>}{chatOpen && <select id="call-translation-language" value={chatLanguage} onChange={(event) => { chatLanguageRef.current = event.target.value; setChatLanguage(event.target.value); setChatTranslations({}); setTranslatedMessages({}); }} aria-label="Translate messages into" className="max-w-32 rounded-lg border border-white/10 bg-zinc-950 px-2 py-1.5 text-xs">{translationLanguages.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select>}<button aria-label="Close panel" onClick={() => { setChatOpen(false); setParticipantsOpen(false); }} className="rounded-full p-1.5 hover:bg-white/10"><X className="size-4"/></button></div></header>
          {participantsOpen ? <div className="flex-1 space-y-2 overflow-y-auto p-3">
            <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3"><Avatar className="size-9"><AvatarImage src={user.image||""}/><AvatarFallback>{user.name?.[0]||"Y"}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{user.name} (you)</p><p className="text-xs text-white/50">{role === "host" ? "Host" : role === "cohost" ? "Co-host" : "In this call"}</p></div>{muted?<MicOff className="size-4 text-rose-300"/>:<Mic className="size-4 text-white/65"/>}</div>
            {peers.map((participant)=><div key={participant.peerId} className="flex items-center gap-3 rounded-xl bg-white/5 p-3"><Avatar className="size-9"><AvatarFallback>{participant.name[0]?.toUpperCase()||"?"}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{participant.name}{participant.handRaised?" ✋":""}</p><p className="text-xs capitalize text-white/50">{participant.role}{participant.connection?` · ${participant.connection}`:""}</p></div>{participant.muted?<MicOff className="size-4 text-rose-300"/>:<Mic className="size-4 text-white/65"/>}{(isHost||role==="cohost")&&participant.role!=="host"&&<details className="relative"><summary className="cursor-pointer list-none rounded-full p-1.5 hover:bg-white/10">···</summary><div className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-white/10 bg-zinc-800 p-1 shadow-xl"><button onClick={()=>hostAction("mute",participant.peerId,!participant.muted)} className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-white/10">{participant.muted?"Ask to unmute":"Mute participant"}</button>{isHost&&<button onClick={()=>hostAction("promote",participant.peerId)} className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-white/10">Make co-host</button>}<button onClick={()=>hostAction("remove",participant.peerId)} className="w-full rounded-lg px-3 py-2 text-left text-xs text-rose-200 hover:bg-white/10">Remove from call</button></div></details>}</div>)}
            {isHost&&<div className="mt-4 space-y-2 rounded-xl border border-white/10 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-white/45">Host controls</p><button onClick={()=>hostAction("lock",undefined,!room?.locked)} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5"><span><LockKeyhole className="mr-2 inline size-4"/>{room?.locked?"Unlock room":"Lock room"}</span><span className="text-xs text-white/50">{room?.locked?"On":"Off"}</span></button><button onClick={()=>hostAction("chat-permission",undefined,!allowChat)} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5"><span>Allow chat</span><span className="text-xs text-white/50">{allowChat?"On":"Off"}</span></button><button onClick={()=>hostAction("screen-permission",undefined,!allowScreenShare)} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5"><span>Allow screen sharing</span><span className="text-xs text-white/50">{allowScreenShare?"On":"Off"}</span></button></div>}
          </div> : <>
            <div className="flex-1 space-y-3 overflow-y-auto p-3">{chat.length===0&&<div className="py-12 text-center"><MessageCircle className="mx-auto size-8 text-white/30"/><p className="mt-3 text-sm text-white/60">Messages stay with people in this room.</p></div>}{chat.map((message)=><div key={message.id} className="rounded-xl bg-white/5 p-3"><div className="flex items-baseline justify-between gap-2"><p className="truncate text-xs font-semibold text-white/75">{message.name}</p><time className="text-[10px] text-white/35">{new Date(message.sentAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</time></div>{message.text&&<><p className="mt-1 whitespace-pre-wrap break-words text-sm">{translatedMessages[message.id] ? chatTranslations[message.id] : message.text}</p><button type="button" onClick={() => void translateMessage(message)} disabled={Boolean(translatingMessageIds[message.id])} className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-md text-xs text-sky-300 hover:text-sky-200 disabled:cursor-wait disabled:opacity-50"><Languages className="size-3.5"/>{translatingMessageIds[message.id] ? "Translating…" : translatedMessages[message.id] ? "Show original" : chatTranslations[message.id] ? "Show translation" : `Translate to ${translationLanguages.find(([code]) => code === chatLanguage)?.[1] || "English"}`}</button>{translationErrors[message.id]&&<p role="status" className="mt-1 text-xs text-amber-200">{translationErrors[message.id]}</p>}</>}{message.file&&<a href={message.file.data} download={message.file.name} className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs hover:bg-white/15"><FileUp className="size-4"/>{message.file.name}</a>}</div>)}<div ref={chatEndRef}/></div>
            <form onSubmit={(event)=>void sendChat(event)} className="border-t border-white/10 p-3"><div className="flex gap-2"><input value={chatText} onChange={(event)=>setChatText(event.target.value)} disabled={!allowChat} maxLength={2000} placeholder={allowChat?"Send a message":"The host turned off chat"} className="min-w-0 flex-1 rounded-full border border-white/10 bg-zinc-950 px-4 py-2.5 text-sm outline-none focus:border-white/25 disabled:opacity-50"/><button disabled={!allowChat||!chatText.trim()} className="rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">Send</button></div><div className="mt-2 flex items-center justify-between"><div className="flex gap-1">{["👍","❤️","😂","👏"].map((emoji)=><button type="button" key={emoji} onClick={()=>send({type:"chat",text:emoji})} className="rounded-lg px-2 py-1 hover:bg-white/10">{emoji}</button>)}</div><label className="cursor-pointer rounded-lg p-2 text-white/65 hover:bg-white/10" title="Share a small file"><FileUp className="size-4"/><input type="file" className="hidden" onChange={(event)=>{const file=event.target.files?.[0];if(file)void sendChat(undefined,file);event.target.value="";}}/></label></div><p className="mt-1 text-[10px] text-white/35">Small files up to 450 KB</p></form>
          </>}
        </aside>}
      </div>}
      {joined&&<div className="sr-only" aria-live="polite">Call duration {formatCallTime(callSeconds)}. {quality}.</div>}
    </div>
  </main>;
}
