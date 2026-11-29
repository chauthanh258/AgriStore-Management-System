import { reviews as mockReviews } from "../../data/admin-mock";
import type { AdminReview } from "../../types/admin";
import type {
  PaginatedResponse,
  ProductReview,
  SetProductReviewApprovalRequest
} from "../../types/api";
import {
  deleteProductReview,
  getProductReviews,
  setProductReviewApproval
} from "./review.service";

const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";

function toProductReview(review: AdminReview): ProductReview {
  return {
    id: review.id,
    productId: review.productId,
    customerName: review.customerName,
    rating: review.rating,
    comment: review.comment,
    isApproved: review.isApproved,
    createdAt: review.createdAt
  };
}

export const reviewRepository = {
  async getProductReviews(
    productId: string,
    params: { page?: number; pageSize?: number; includePending?: boolean } = {}
  ): Promise<PaginatedResponse<ProductReview>> {
    if (!useMock) return getProductReviews(productId, params);

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const matchingReviews = mockReviews
      .filter((review) =>
        review.productId === productId &&
        (params.includePending || review.isApproved)
      )
      .sort((left, right) =>
        right.createdAt.localeCompare(left.createdAt) ||
        left.id.localeCompare(right.id)
      );

    return {
      items: matchingReviews
        .slice((page - 1) * pageSize, page * pageSize)
        .map(toProductReview),
      page,
      pageSize,
      totalCount: matchingReviews.length,
      totalPages: Math.ceil(matchingReviews.length / pageSize)
    };
  },

  async setProductReviewApproval(
    reviewId: string,
    request: SetProductReviewApprovalRequest
  ): Promise<ProductReview> {
    if (!useMock) return setProductReviewApproval(reviewId, request);

    const review = mockReviews.find((item) => item.id === reviewId);
    if (!review) throw new Error("Không tìm thấy đánh giá.");
    review.isApproved = request.isApproved;
    return toProductReview(review);
  },

  async deleteProductReview(reviewId: string): Promise<void> {
    if (!useMock) return deleteProductReview(reviewId);

    const index = mockReviews.findIndex((item) => item.id === reviewId);
    if (index < 0) throw new Error("Không tìm thấy đánh giá.");
    mockReviews.splice(index, 1);
  }
};
