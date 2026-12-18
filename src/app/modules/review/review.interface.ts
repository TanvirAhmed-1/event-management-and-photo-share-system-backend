export interface ICreateReviewRequest {
  name: string;
  roleLabel?: string;
  rating: number;
  comment: string;
  imageUrl?: string;
  showOnHome?: boolean;
  userId?: string;
  eventId?: string;
}

export interface IUpdateReviewRequest {
  name?: string;
  roleLabel?: string;
  rating?: number;
  comment?: string;
  showOnHome?: boolean;
}
