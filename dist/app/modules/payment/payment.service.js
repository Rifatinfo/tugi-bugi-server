"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentService = exports.successPayment = void 0;
const http_status_codes_1 = require("http-status-codes");
const prisma_1 = __importDefault(require("../../../shared/prisma"));
const client_1 = require("@prisma/client");
const ApiError_1 = __importDefault(require("../../errors/ApiError"));
const sendEmail_1 = require("../../../utils/sendEmail");
const invoiceUrl_1 = require("../../../utils/invoiceUrl");
const invoice_1 = require("../../../utils/invoice");
const sslCommerz_service_1 = require("../sslCommerz/sslCommerz.service");
const order_service_1 = require("../order/order.service");
// export const successPayment = async (query: Record<string, string>) => {
//   const { transactionId } = query;
//   if (!transactionId) {
//     throw new ApiError(StatusCodes.BAD_REQUEST, "Transaction ID is required");
//   }
//   // ================= FIND PAYMENT ================= //
//   const payment = await prisma.payment.findUnique({
//     where: { transactionId },
//     include: {
//       order: {
//         include: {
//           items: true,
//           user: true, // optional: guest users may not have a user
//         },
//       },
//     },
//   });
//   if (!payment) {
//     throw new ApiError(StatusCodes.NOT_FOUND, "Payment not found");
//   }
//   const order = payment.order;
//   // ================= ALREADY PAID ================= //
//   if (payment.paymentStatus === PaymentStatus.PAID) {
//     return {
//       success: true,
//       message: "Payment already processed",
//       orderId: order.id,
//       invoiceUrl: order.invoiceUrl,
//     };
//   }
//   // ================= TRANSACTION PROCESSING ================= //
//   await prisma.$transaction(async (tx) => {
//     // Update payment status
//     await tx.payment.update({
//       where: { id: payment.id },
//       data: { paymentStatus: PaymentStatus.PAID, paidAt: new Date() },
//     });
//     // Update order status
//     await tx.order.update({
//       where: { id: order.id },
//       data: {
//         paymentStatus: PaymentStatus.PAID,
//         orderStatus: OrderStatus.CONFIRMED,
//       },
//     });
//   });
//   // ================= GENERATE INVOICE ================= //
//  const orderSerialId = generateOrderSerial();
//   const pdfBuffer = await generateInvoice({
//     id: order.id,
//     orderSerial: orderSerialId, 
//     checkoutEmail: order.checkoutEmail,
//     name: order.name,
//     phone: order.phone,
//     address: order.address,
//     state: order.state,
//     paymentMethod: "Online Payment (SSLCommerz)",
//     paymentStatus: "PAID",
//     deliveryType:
//       order.deliveryType === "OUTSIDE_DHAKA" ? "outside_dhaka" : "inside_dhaka",
//     deliveryCharge: Number(order.deliveryCharge),
//     subtotal: order.subtotal,
//     totalAmount: order.totalAmount,
//     createdAt: order.createdAt,
//     items: order.items.map((item) => ({
//       productName: item.productName,
//       price: item.price,
//       quantity: item.quantity,
//       total: item.total,
//       color: item.color,
//       size: item.size,
//       sku: item.sku,
//     })),
//   });
//   // ================= SAVE INVOICE ================= //
//   const invoiceUrl = await saveInvoicePdf(pdfBuffer, `invoice-${order.id}`);
//   const updatedPayment = await prisma.payment.update({
//     where: { id: payment.id },
//     data: { invoiceUrl },
//   });
//   const updatedOrder = await prisma.order.update({
//     where: { id: order.id },
//     data: { invoiceUrl },
//   });
//   payment.invoiceUrl = invoiceUrl;
//   order.invoiceUrl = invoiceUrl;
//   // ================= SEND EMAIL ================= //
//   const emailToSend = order.user?.email; // guest users may not have a user
//   if (emailToSend) {
//     await sendEmail({
//       to: emailToSend,
//       subject: "Payment Successful - Order Invoice",
//       templateName: "order-confirmation",
//       templateData: {
//         name: order.name,
//         orderId: order.id,
//         totalAmount: order.totalAmount,
//         address: `${order.address}, ${order.state}`,
//         items: order.items,
//         subtotal: order.subtotal,
//         shipping: order.deliveryCharge,
//         paymentMethod: "Online (SSLCommerz)",
//         paymentStatus: "Paid",
//       },
//       attachments: [
//         {
//           filename: `invoice-${order.id}.pdf`,
//           content: pdfBuffer,
//           contentType: "application/pdf",
//         },
//       ],
//     });
//   }
//   return {
//     success: true,
//     message: "Payment processed successfully",
//     orderId: order.id,
//     invoiceUrl: updatedOrder.invoiceUrl,
//   };
// };
const successPayment = (query) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { transactionId } = query;
    if (!transactionId) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, "Transaction ID is required");
    }
    // ================= FIND PAYMENT ================= //
    const payment = yield prisma_1.default.payment.findUnique({
        where: { transactionId },
        include: {
            order: {
                include: {
                    items: true,
                    user: true,
                },
            },
        },
    });
    if (!payment) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, "Payment not found");
    }
    const order = payment.order;
    // ================= ALREADY PAID (idempotency guard) ================= //
    if (payment.paymentStatus === client_1.PaymentStatus.PAID) {
        return {
            success: true,
            message: "Payment already processed",
            orderId: order.id,
            invoiceUrl: order.invoiceUrl,
        };
    }
    // ================= MARK AS PAID (parallel updates inside transaction) ================= //
    yield prisma_1.default.$transaction((tx) => __awaiter(void 0, void 0, void 0, function* () {
        yield Promise.all([
            tx.payment.update({
                where: { id: payment.id },
                data: {
                    paymentStatus: client_1.PaymentStatus.PAID,
                    paidAt: new Date(),
                },
            }),
            tx.order.update({
                where: { id: order.id },
                data: {
                    paymentStatus: client_1.PaymentStatus.PAID,
                    orderStatus: client_1.OrderStatus.CONFIRMED,
                },
            }),
        ]);
    }));
    // ================= FIRE-AND-FORGET: PDF + EMAIL + INVOICE URL SAVE ================= //
    // Response is returned immediately — PDF generation runs in background
    setImmediate(() => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        try {
            // FIX: use orderSerialId saved on the order at creation time.
            // If your schema stores it, use order.orderSerialId.
            // Fallback: generate one (will differ from creation-time serial — fix by storing it on order).
            const orderSerialId = (_a = order.orderSerialId) !== null && _a !== void 0 ? _a : (0, order_service_1.generateOrderSerial)();
            const pdfBuffer = yield (0, invoice_1.generateInvoice)({
                id: order.id,
                orderSerial: orderSerialId,
                checkoutEmail: order.checkoutEmail,
                name: order.name,
                phone: order.phone,
                address: order.address,
                state: order.state,
                paymentMethod: "Online Payment (SSLCommerz)",
                paymentStatus: "PAID",
                deliveryType: order.deliveryType === "OUTSIDE_DHAKA"
                    ? "outside_dhaka"
                    : "inside_dhaka",
                deliveryCharge: Number(order.deliveryCharge),
                subtotal: order.subtotal,
                totalAmount: order.totalAmount,
                createdAt: order.createdAt,
                items: order.items.map((item) => ({
                    productName: item.productName,
                    price: item.price,
                    quantity: item.quantity,
                    total: item.total,
                    color: item.color,
                    size: item.size,
                    sku: item.sku,
                })),
            });
            // Save PDF + update both records in parallel
            const [invoiceUrl] = yield Promise.all([
                (0, invoiceUrl_1.saveInvoicePdf)(pdfBuffer, `invoice-${order.id}`),
                // DB updates and email kicked off after invoiceUrl is ready below
            ]);
            // FIX: check both registered user email AND guest checkoutEmail
            const emailToSend = (_d = (_c = (_b = order.user) === null || _b === void 0 ? void 0 : _b.email) !== null && _c !== void 0 ? _c : order.checkoutEmail) !== null && _d !== void 0 ? _d : null;
            yield Promise.all([
                // Save invoiceUrl to both payment and order in parallel
                prisma_1.default.payment.update({
                    where: { id: payment.id },
                    data: { invoiceUrl },
                }),
                prisma_1.default.order.update({
                    where: { id: order.id },
                    data: { invoiceUrl },
                }),
                // Send email (skipped silently if no address found)
                emailToSend
                    ? (0, sendEmail_1.sendEmail)({
                        to: emailToSend,
                        subject: "Payment Successful — Your Order Invoice",
                        html: (0, order_service_1.buildOrderEmailHtml)(Object.assign(Object.assign({}, order), { paymentMethod: "Online (SSLCommerz)", paymentStatus: "PAID" })),
                        attachments: [
                            {
                                filename: `invoice-${order.id}.pdf`,
                                content: pdfBuffer,
                                contentType: "application/pdf",
                            },
                        ],
                    })
                    : Promise.resolve(),
            ]);
        }
        catch (err) {
            // Order is already confirmed — log but never crash
            console.error(`[Payment ${payment.id}] Post-processing failed:`, err);
        }
    }));
    // Return immediately — don't wait for PDF/email
    return {
        success: true,
        message: "Payment processed successfully",
        orderId: order.id,
        // invoiceUrl will be null here (generated in background) — frontend
        // should poll or use a webhook if it needs the URL immediately
        invoiceUrl: (_a = order.invoiceUrl) !== null && _a !== void 0 ? _a : null,
    };
});
exports.successPayment = successPayment;
/**===============================================
 *=============== FAIL PAYMENT =================
 =================================================*/
const failPayment = (query) => __awaiter(void 0, void 0, void 0, function* () {
    const { transactionId } = query;
    if (!transactionId) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, "Transaction ID missing");
    }
    const payment = yield prisma_1.default.payment.findUnique({
        where: { transactionId },
    });
    if (!payment) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, "Payment not found");
    }
    //================ Prevent double update ================//
    if (payment.paymentStatus === client_1.PaymentStatus.PAID) {
        return { success: false, message: "Payment already completed" };
    }
    yield prisma_1.default.$transaction((tx) => __awaiter(void 0, void 0, void 0, function* () {
        yield tx.payment.update({
            where: { id: payment.id },
            data: {
                paymentStatus: client_1.PaymentStatus.FAILED,
                failedAt: new Date(),
            },
        });
        yield tx.order.update({
            where: { id: payment.orderId },
            data: {
                paymentStatus: client_1.PaymentStatus.FAILED,
                orderStatus: client_1.OrderStatus.PENDING
            },
        });
    }));
    return { success: true, message: "Payment failed" };
});
/**===============================================
 *=============== CANCEL PAYMENT =================
 =================================================*/
const cancelPayment = (query) => __awaiter(void 0, void 0, void 0, function* () {
    const { transactionId } = query;
    if (!transactionId) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, "Transaction ID missing");
    }
    const payment = yield prisma_1.default.payment.findUnique({
        where: { transactionId },
    });
    if (!payment) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, "Payment not found");
    }
    // Prevent double update
    if (payment.paymentStatus === client_1.PaymentStatus.PAID) {
        return { success: false, message: "Payment already completed" };
    }
    yield prisma_1.default.$transaction((tx) => __awaiter(void 0, void 0, void 0, function* () {
        yield tx.payment.update({
            where: { id: payment.id },
            data: {
                paymentStatus: client_1.PaymentStatus.CANCELED,
                cancelledAt: new Date(),
            },
        });
        yield tx.order.update({
            where: { id: payment.orderId },
            data: {
                paymentStatus: client_1.PaymentStatus.CANCELED,
                orderStatus: client_1.OrderStatus.PENDING,
            },
        });
    }));
    return { success: true, message: "Payment cancelled" };
});
const initPayment = (orderId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    //============= 1 Find the order ==================//
    const order = yield prisma_1.default.order.findUnique({
        where: { id: orderId },
        include: { payment: true, user: true, items: true, },
    });
    if (!order) {
        throw new ApiError_1.default(404, "Order not found");
    }
    const payment = order.payment;
    if (!payment) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, "Payment record not found for this order");
    }
    //=============== 3 Prepare SSLCommerz payload ==================//
    const sslPayload = {
        name: order.name,
        email: ((_a = order.user) === null || _a === void 0 ? void 0 : _a.email) || order.checkoutEmail,
        phone: order.phone,
        address: order.address,
        totalAmount: Number(payment.amount),
        transactionId: payment.transactionId,
    };
    //================ 4 Call SSLCommerz API ==================//
    const sslPayment = yield sslCommerz_service_1.SSLService.sslPaymentInit(sslPayload);
    //================ 5 Return payment URL ==================//
    return {
        paymentUrl: sslPayment.GatewayPageURL,
    };
});
exports.PaymentService = {
    successPayment: exports.successPayment,
    failPayment,
    cancelPayment,
    initPayment
};
