import { CircleHelp, LoaderCircle } from "lucide-react";

const viewportHeight = "min-h-[calc(100dvh-8rem)] md:min-h-[calc(100dvh-4rem)]";

export function CenteredLoading({ message, detail }: { message: string; detail?: string }) {
    return (
        <div role="status" aria-live="polite" className={`grid ${viewportHeight} place-items-center px-6 py-10 text-center`}>
            <div className="flex max-w-sm flex-col items-center">
                <span className="mb-5 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <LoaderCircle className="size-7 animate-spin" aria-hidden="true" />
                </span>
                <p className="text-base font-semibold text-foreground">{message}</p>
                {detail && <p className="mt-2 text-sm leading-6 text-muted-foreground">{detail}</p>}
            </div>
        </div>
    );
}

export function CenteredNotice({ title, detail }: { title: string; detail?: string }) {
    return (
        <section className={`grid ${viewportHeight} place-items-center px-6 py-10 text-center`}>
            <div className="flex max-w-sm flex-col items-center">
                <span className="mb-5 flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <CircleHelp className="size-7" aria-hidden="true" />
                </span>
                <h1 className="text-lg font-semibold text-foreground">{title}</h1>
                {detail && <p className="mt-2 text-sm leading-6 text-muted-foreground">{detail}</p>}
            </div>
        </section>
    );
}
