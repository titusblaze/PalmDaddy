import { Leaf, Palmtree, Users } from 'lucide-react'

const storyImage = 'https://res.cloudinary.com/db3qhuau/image/upload/v1796039614/The_Man_Image.png'

export default function OurPalmDaddy({ settings = {} }) {
  const image = settings.palm_story_image_url || storyImage
  const eyebrowLines = (settings.palm_story_eyebrow || 'THE MAN BEHIND THE NAME').replace(' THE NAME', '\nTHE NAME').split(/\\n|\n/)
  return (
    <section
      className="palm-daddy-story"
      id="our-palm-daddy"
      style={{ '--palm-daddy-story-image': `url("${image}")` }}
    >
      <div className="palm-daddy-story-copy">
        <span className="palm-daddy-story-eyebrow">{eyebrowLines.map((line, index) => <span key={index}>{index > 0 && <br />}{line}</span>)}</span>
        <h2>{settings.palm_story_title || 'Our Palm Daddy'}</h2>
        <span className="palm-daddy-story-underline" />
        <p>{settings.palm_story_paragraph_1 || 'Palm Daddy is inspired by this remarkable man — a true son of the palmyra land.'}</p>
        <p>{settings.palm_story_paragraph_2 || 'For years, he has lived in tune with the palm, climbing, tapping and sharing the purity of Pathaneer with his community.'}</p>
        <p>{settings.palm_story_paragraph_3 || 'His simplicity, strength and deep respect for nature taught us the value of what the palmyra gives — a natural, nourishing drink that fuels life, even in the harshest heat.'}</p>
        <div className="palm-daddy-story-values">
          <div><Palmtree /><span>A Keeper of<br />Tradition</span></div>
          <div><Leaf /><span>A Life<br />Close to Nature</span></div>
          <div><Users /><span>An Inspiration<br />for Palm Daddy</span></div>
        </div>
      </div>
    </section>
  )
}
