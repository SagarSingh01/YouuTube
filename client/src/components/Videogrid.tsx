"use client"

import  { useEffect, useState } from 'react'
import Videocard from './Videocard'
import { API } from '../lib/AuthContext';

function Videogrid() {
    const user = {
        id: "1",
        name: "John Doe",
        email: "johndoe@gmail.com",
        image: "https://github.com/shadcn.png?height=32&width=32",
    };

    const [video, setVideo] = useState<any>(null)

    useEffect(() => {
        const fetchVideos = async () => {
            try {
                const res = await API.get("/api/video/get")
                setVideo(res.data.videos)
            } catch (error) {
                console.log(error)
            }
        }
        fetchVideos()
    }, [])


    return (
        <div className='grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 md:ml-50'>
            {user && video?.map((video: any) => (
                <Videocard key={video._id} video={video} />
            ))}
        </div>
    )
}

export default Videogrid