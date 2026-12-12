import { useRouter } from 'next/navigation';
import { ChangeEvent, FormEvent, useState } from 'react'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';
import { API, useAuth } from '@/lib/AuthContext';

interface ChannelDialogueProps {
    isOpen: boolean;
    onClose: () => void;
    channelData?: { name?: string; description?: string };
    mode: "create" | "edit";
}

function Channeldialogue({ isOpen, onClose, channelData, mode }: ChannelDialogueProps) {
    const { user, login } = useAuth();

    const router = useRouter();
    const [formdata, setFormdata] = useState(() => ({
        name: mode === "edit" ? channelData?.name || "" : user?.name || "",
        description: channelData?.description || ""
    }));
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    function handleChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
        const { name, value } = e.target;
        setFormdata((prev) => ({ ...prev, [name]: value }));
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!user?._id || !formdata.name.trim() || isSubmitting) return;
        setIsSubmitting(true);
        setErrorMessage("");
        try {
            const res = await API.post("/api/channel", {
                name: formdata.name.trim(),
                description: formdata.description.trim(),
            });
            if (res.data?.user) login(res.data.user);
            router.push(`/channel/${res.data.channel._id}`)
            onClose()
        } catch (error) {
            console.log(error)
            setErrorMessage("We couldn’t save your channel. Check your connection and try again.");
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {mode === "create" ? "Create your Channel" : "Edit your Channel"}
                    </DialogTitle>
                </DialogHeader>
                <form id="channel-form" onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">{formdata.name[0]?.toUpperCase() || "Y"}</span>
                        <p className="text-sm text-muted-foreground">A channel gives you a home for your videos and a name viewers can recognize.</p>
                    </div>
                    <div>
                        <label htmlFor="name">
                            Channel Name
                        </label>
                        <Input id='name' name='name' value={formdata.name} onChange={handleChange} maxLength={60} required placeholder="Choose a channel name" />
                    </div>
                    {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
                    <div>
                        <label htmlFor="description">
                            Channel Description
                        </label>
                        <Textarea id='description' name='description' value={formdata.description} onChange={handleChange} rows={4} />
                    </div>
                </form>
                <DialogFooter>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button form="channel-form" type='submit' disabled={isSubmitting || !formdata.name.trim()}>{isSubmitting ? "Saving..." : mode === "create" ? "Create Channel" : "Save Changes"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default Channeldialogue;
