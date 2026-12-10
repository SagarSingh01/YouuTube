'use client'

import React, { useState } from 'react'
import { Button } from './ui/button';

const categories = ["All", "Music", "Gaming", "Movies", "News", "Sports", "Technology", "Comedy", "Education", "Science", "Travel", "Food", "Fashion"];

function Category() {
    const [activeCategory, setActiveCategory] = useState("All");
    return (
        <div className='flex gap-2 mb-6 overflow-x-auto pb-2 md:ml-50'>
            {categories.map((tab) => (
                <Button variant={activeCategory === tab ? "default" : "outline"} className='whitespace-nowrap cursor-pointer' key={tab} onClick={() => setActiveCategory(tab)}>{tab}</Button>
            ))}
        </div>
    )
}

export default Category