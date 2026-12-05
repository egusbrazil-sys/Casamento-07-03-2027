import { motion } from 'motion/react';
import conviteImage from '../assets/images/convite.png';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

export default function Invitation() {
  const { settings } = useApp();
  return (
    <section 
      id="convite"
      className="relative w-full z-30 flex flex-col items-center justify-center -mt-28 sm:-mt-44 md:-mt-64 lg:-mt-80 xl:-mt-[32rem] pb-0 pt-0 overflow-hidden p-0 m-0"
    >
      {/* The Invitation Letter/Image - Fullscreen wide and spectacular */}
      <div className="w-full max-w-none px-0 mx-0 flex flex-col items-center justify-center pointer-events-auto">
         <motion.div 
           initial={{ opacity: 0, scale: 0.95 }}
           whileInView={{ opacity: 1, scale: 1 }}
           viewport={{ once: true }}
           transition={{ duration: 1.5, ease: "easeOut" }}
           className="w-full flex justify-center items-center relative p-0 m-0 border-0 outline-none"
         >
           <EditableElement 
             id="invitation_img"
             field="invitationImageUrl"
             isImage
             defaultContent={conviteImage}
             className="w-[100vw] lg:w-[95vw] h-auto select-none block p-0 m-0 border-none outline-none bg-transparent shadow-2xl"
           />
         </motion.div>
      </div>
    </section>
  );
}

