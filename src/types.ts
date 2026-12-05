export interface Message {
  id: string;
  name: string;
  content: string;
  createdAt: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  spotifyUri: string;
}

export interface GuestData {
  name: string;
  attendance: boolean;
  message: string;
}
