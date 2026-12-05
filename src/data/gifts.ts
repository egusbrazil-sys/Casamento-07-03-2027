export interface GiftItem {
  id: string;
  name: string;
  price: number;
  image: string;
}

export const EXTENDED_GIFTS: GiftItem[] = [
  // Top 6 - Mistura de engraçados e comuns (conforme solicitado)
  { id: 'f16', name: 'Cota para João tirar foto', price: 104.05, image: '/IMG_0523.png' },
  { id: 'g27', name: 'Micro-ondas', price: 650, image: '/IMG_0500.png' },
  { id: 'f2', name: 'Robô aspirador (liberar Laianny e João)', price: 1248.57, image: '/IMG_0505.png' },
  { id: 'f7', name: 'Só para não dizer que não dei nada', price: 83.24, image: 'https://images.unsplash.com/photo-1513506494266-1c7815cf177d?auto=format&fit=crop&q=80&w=300' },
  { id: 'g42', name: 'Batedeira planetária', price: 550, image: '/IMG_0510.jpeg' },
  { id: 'f8', name: '1 mês de almoço para noivos', price: 416.19, image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&q=80&w=300' },

  // Rest of the list
  { id: 'g1', name: 'Caneca personalizada', price: 20, image: '/IMG_0495.jpeg' },
  { id: 'g2', name: 'Pano de prato bordado', price: 25, image: '/IMG_0494.jpeg' },
  { id: 'g3', name: 'Kit colher de silicone', price: 30, image: '/IMG_0497.jpeg' },
  { id: 'g4', name: 'Porta-temperos', price: 35, image: '/IMG_0498.jpeg' },
  { id: 'g5', name: 'Velas aromáticas', price: 40, image: '/IMG_0496.jpeg' },
  { id: 'g6', name: 'Toalha de rosto', price: 45, image: 'https://images.unsplash.com/photo-1583947581924-860bda6a26df?auto=format&fit=crop&q=80&w=300' },
  { id: 'g7', name: 'Cabides de veludo (kit)', price: 50, image: 'https://images.unsplash.com/photo-1506729623306-b5a934d88b53?auto=format&fit=crop&q=80&w=300' },
  { id: 'g8', name: 'Tapete de banheiro', price: 60, image: '/IMG_0490.webp' },
  { id: 'g9', name: 'Forma de bolo', price: 65, image: 'https://images.unsplash.com/photo-1518057111178-44a106bad636?auto=format&fit=crop&q=80&w=300' },
  { id: 'g10', name: 'Organizadores de geladeira', price: 70, image: 'https://images.unsplash.com/photo-1595187123982-f542fc7d7d54?auto=format&fit=crop&q=80&w=300' },
  { id: 'g11', name: 'Frigideira antiaderente pequena', price: 80, image: '/IMG_0492.jpeg' },
  { id: 'g12', name: 'Kit taças', price: 90, image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&q=80&w=300' },
  { id: 'g13', name: 'Jogo americano (4 lugares)', price: 100, image: '/IMG_0493.jpeg' },
  { id: 'g14', name: 'Escorredor de louça', price: 120, image: 'https://images.unsplash.com/photo-1585672841ef9-f3900be46614?auto=format&fit=crop&q=80&w=300' },
  { id: 'g15', name: 'Kit facas cozinha', price: 130, image: 'https://images.unsplash.com/photo-1593618998160-e34014e67546?auto=format&fit=crop&q=80&w=300' },
  { id: 'g16', name: 'Ferro de passar', price: 150, image: '/IMG_0491.webp' },
  { id: 'g17', name: 'Liquidificador', price: 180, image: '/IMG_0499.webp' },
  { id: 'g18', name: 'Cafeteira elétrica simples', price: 200, image: '/IMG_0488.webp' },
  { id: 'g19', name: 'Conjunto de panelas básico', price: 220, image: 'https://images.unsplash.com/photo-1584990344616-3b9427ae52d2?auto=format&fit=crop&q=80&w=300' },
  { id: 'g20', name: 'Jogo de toalhas premium', price: 250, image: 'https://images.unsplash.com/photo-1616627561839-074385245ff6?auto=format&fit=crop&q=80&w=300' },
  { id: 'g21', name: 'Jogo de cama casal', price: 280, image: 'https://images.unsplash.com/photo-1522771731478-44ba1df3d53b?auto=format&fit=crop&q=80&w=300' },
  { id: 'g22', name: 'Edredom casal', price: 300, image: 'https://images.unsplash.com/photo-1551893086-663853e4b020?auto=format&fit=crop&q=80&w=300' },
  { id: 'g23', name: 'Ventilador', price: 350, image: '/IMG_0508.webp' },
  { id: 'g24', name: 'Air fryer pequena', price: 400, image: '/IMG_0502.png' },
  { id: 'g25', name: 'Faqueiro completo', price: 450, image: 'https://images.unsplash.com/photo-1591019688320-94f4c7d0d048?auto=format&fit=crop&q=80&w=300' },
  { id: 'g26', name: 'Purificador de água simples', price: 500, image: 'https://images.unsplash.com/photo-1585829365294-bb7560d3d52c?auto=format&fit=crop&q=80&w=300' },
  { id: 'g28', name: 'Aspirador portátil', price: 700, image: '/IMG_0507.png' },
  { id: 'f1', name: 'Cota para ser o parente favorito', price: 832.38, image: 'https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&q=80&w=300' },
  { id: 'f6', name: 'Cota dos amigos para sempre', price: 728.33, image: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=300' },
  { id: 'f3', name: 'Vale gasolina para o casamento', price: 145.67, image: 'https://images.unsplash.com/photo-1549813069-f95e44d7f498?auto=format&fit=crop&q=80&w=300' },
  { id: 'f4', name: 'Ajuda na lua de mel', price: 208.09, image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=300' },
  { id: 'f14', name: 'Primeira ida ao supermercado juntos', price: 624.28, image: 'https://images.unsplash.com/photo-1506484381205-f7945653044d?auto=format&fit=crop&q=80&w=300' },
  { id: 'f15', name: 'Vale 1 mês de streamings', price: 249.71, image: 'https://images.unsplash.com/photo-1522869635100-9f4c5e86aa37?auto=format&fit=crop&q=80&w=300' }
];
