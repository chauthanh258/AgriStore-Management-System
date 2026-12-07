import { mockCheckoutQuote, mockOrder } from "../../lib/mock-api";
import { createOnlineOrder, getCheckoutQuote } from "./order.service";
import type { CheckoutQuoteRequest, CreateOnlineOrderRequest } from "../../types/api";

const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";

export const orderRepository = {
  isMockMode: useMock,
  getCheckoutQuote: (
    request: CheckoutQuoteRequest,
    mockShippingFee = 0
  ) => useMock
    ? mockCheckoutQuote(request, mockShippingFee)
    : getCheckoutQuote(request),
  createOnlineOrder: (request: CreateOnlineOrderRequest) => useMock
    ? mockOrder(request)
    : createOnlineOrder(request)
};
