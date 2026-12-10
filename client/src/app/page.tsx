import Category from '@/components/Category'
import Videogrid from '@/components/Videogrid'

function page() {
  return (
    <main className='flex-1 p-4'>
      <Category />
      <Videogrid />
    </main>
  )
}

export default page