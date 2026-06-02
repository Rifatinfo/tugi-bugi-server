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
exports.SSLService = exports.validatePayment = void 0;
const axios_1 = __importDefault(require("axios"));
const http_status_codes_1 = __importDefault(require("http-status-codes"));
const prisma_1 = __importDefault(require("../../../shared/prisma"));
const ApiError_1 = __importDefault(require("../../errors/ApiError"));
const config_1 = require("../../../config");
const sslPaymentInit = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const data = {
            store_id: config_1.envVars.SSL_STORE_ID,
            store_passwd: config_1.envVars.SSL_STORE_PASS,
            total_amount: payload.totalAmount,
            currency: "BDT",
            tran_id: payload.transactionId,
            success_url: `${config_1.envVars.SSL_SUCCESS_BACKEND_URL}?transactionId=${payload.transactionId}&amount=${payload.totalAmount}&status=success`,
            fail_url: `${config_1.envVars.SSL_FAIL_BACKEND_URL}?transactionId=${payload.transactionId}&amount=${payload.totalAmount}&status=fail`,
            cancel_url: `${config_1.envVars.SSL_CANCEL_BACKEND_URL}?transactionId=${payload.transactionId}&amount=${payload.totalAmount}&status=cancel`,
            ipn_url: config_1.envVars.SSL_IPN_URL,
            shipping_method: "NO",
            product_name: "Order Payment",
            product_category: "Ecommerce",
            product_profile: "general",
            cus_name: payload.name,
            cus_email: payload.email,
            cus_add1: payload.address,
            cus_city: "Dhaka",
            cus_state: "Dhaka",
            cus_postcode: "1000",
            cus_country: "Bangladesh",
            cus_phone: payload.phone,
            ship_name: payload.name,
            ship_add1: payload.address,
            ship_city: "Dhaka",
            ship_postcode: "1000",
            ship_country: "Bangladesh",
        };
        const response = yield (0, axios_1.default)({
            method: "POST",
            url: config_1.envVars.SSL_PAYMENT_API,
            data: data,
            headers: { "Content-Type": "application/x-www-form-urlencoded" }
        });
        return response.data;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
    }
    catch (error) {
        throw new ApiError_1.default(http_status_codes_1.default.BAD_REQUEST, error.message);
    }
});
const validatePayment = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        //===================== 1 Call SSLCommerz validation API ======================//
        const response = yield axios_1.default.get(`${config_1.envVars.SSL_VALIDATION_API}?val_id=${payload.val_id}&store_id=${config_1.envVars.SSL_STORE_ID}&store_passwd=${config_1.envVars.SSL_STORE_PASS}`);
        const validationData = response.data;
        //================== 2 Check payment status from SSL ==================//
        if (validationData.status !== "VALID") {
            throw new ApiError_1.default(400, "Payment validation failed");
        }
        //================== 3 Find payment by transactionId ==================//
        const payment = yield prisma_1.default.payment.findUnique({
            where: { transactionId: payload.tran_id },
        });
        if (!payment) {
            throw new ApiError_1.default(404, "Payment record not found");
        }
        //============= 4 Update payment + order in a transaction================//
        yield prisma_1.default.$transaction((tx) => __awaiter(void 0, void 0, void 0, function* () {
            yield tx.payment.update({
                where: { id: payment.id },
                data: {
                    gatewayStatus: validationData.status,
                    validationId: validationData.val_id,
                    bankTranId: validationData.bank_tran_id,
                    cardType: validationData.card_type,
                    cardIssuer: validationData.card_issuer,
                    paymentGatewayData: validationData, // JSON field
                },
            });
        }));
        return {
            success: true,
            message: "Payment validated successfully",
        };
    }
    catch (error) {
        console.error(error);
        throw new ApiError_1.default(401, `Payment Validation Error: ${error.message}`);
    }
});
exports.validatePayment = validatePayment;
exports.SSLService = {
    sslPaymentInit,
    validatePayment: exports.validatePayment
};
