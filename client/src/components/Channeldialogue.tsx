import { useRouter } from 'next/navigation';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';
import { API, useAuth } from '@/lib/AuthContext';

function Channeldialogue({ isOpen, onClose, channelData, mode }: any) {
    const { user, login } = useAuth();

    const router = useRouter();
    const [formdata, setFormdata] = useState({
        name: "",
        description: ""
    });
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (channelData && mode === "edit") {
            setFormdata({
                name: channelData.name || "",
                description: channelData.description || "",
            });
        }
        else {
            setFormdata({
                name: user?.name || "",
                description: ""
            });
        }
    }, [channelData]);

    function handleChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
        const { name, value } = e.target;
        setFormdata((prev) => ({ ...prev, [name]: value }));
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const payload = {
            channelName: formdata.name,
            description: formdata.description
        }
        try {
            const res = await API.patch(`/api/auth/update/${user._id}`, payload)
            login(res?.data?.updatedProfile)
            router.push(`/channel/${user?._id}`)
        } catch (error) {
            console.log(error)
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
                <form onSubmit={handleSubmit}>
                    <div>
                        <label htmlFor="name">
                            Channel Name
                        </label>
                        <Input id='name' name='name' value={formdata.name} onChange={handleChange} />
                    </div>
                    <div>
                        <label htmlFor="description">
                            Channel Description
                        </label>
                        <Textarea id='description' name='description' value={formdata.description} onChange={handleChange} rows={4} />
                    </div>
                </form>
                <DialogFooter>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSubmit} type='submit' disabled={isSubmitting}>{isSubmitting ? "Saving..." : mode === "create" ? "Create Channel" : "Save Changes"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default Channeldialogue;