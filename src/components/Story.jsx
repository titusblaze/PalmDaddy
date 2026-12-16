import { ArrowRight } from 'lucide-react'

export default function Story({ settings = {} }) {
  return (
    <section className="story" id="story">
      <div className="story-image">
        <img src={settings.story_image_url || 'https://res.cloudinary.com/db3qhuau/image/upload/v1796039611/Story_Section_Image.png'} alt="Palmyra palms at sunset" />
      </div>
      <div className="story-copy">
        <h2>{settings.story_title || 'The Pathaneer Story'}</h2>
        <p>{settings.story_description || 'Pathaneer (Neera) is the fresh, natural nectar of the palmyra palm — light, subtly sweet and rich in natural goodness. At Palm Daddy, we bring this heritage ingredient to life through modern, refreshing beverages for today’s generation.'}</p>
        <a className="text-link" href="#find-us">Our Story <ArrowRight size={16} /></a>
      </div>
    </section>
  )
}
