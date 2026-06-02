-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "orderNote" TEXT;

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "validationId" TEXT,
    "bankTranId" TEXT,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "gatewayStatus" TEXT,
    "paymentMethod" TEXT,
    "cardType" TEXT,
    "cardIssuer" TEXT,
    "paymentGatewayData" JSONB,
    "amount" DECIMAL(10,2) NOT NULL,
    "storeAmount" DECIMAL(10,2),
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "currencyAmount" DECIMAL(10,2),
    "riskLevel" TEXT,
    "riskTitle" TEXT,
    "invoiceUrl" TEXT,
    "paidAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payments_orderId_key" ON "payments"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_transactionId_key" ON "payments"("transactionId");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
