-- CreateTable
CREATE TABLE "ResearchLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "participantCode" TEXT NOT NULL,
    "captureId" TEXT NOT NULL,
    "receiptImageId" TEXT,
    "uploadAt" TIMESTAMP(3) NOT NULL,
    "savedAt" TIMESTAMP(3),
    "extractSource" TEXT NOT NULL,
    "extractModel" TEXT NOT NULL,
    "extractMs" INTEGER NOT NULL,
    "failReason" TEXT,
    "llmValues" JSONB,
    "confirmedValues" JSONB,
    "correctedFieldsCount" INTEGER,
    "productsLlmCount" INTEGER,
    "productsPreselectedCount" INTEGER,
    "productsSavedCount" INTEGER,
    "productsRenamedCount" INTEGER,
    "productsPriceChangedCount" INTEGER,

    CONSTRAINT "ResearchLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResearchLog_captureId_key" ON "ResearchLog"("captureId");

-- CreateIndex
CREATE INDEX "ResearchLog_userId_idx" ON "ResearchLog"("userId");

-- CreateIndex
CREATE INDEX "ResearchLog_receiptImageId_idx" ON "ResearchLog"("receiptImageId");

-- AddForeignKey
ALTER TABLE "ResearchLog" ADD CONSTRAINT "ResearchLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchLog" ADD CONSTRAINT "ResearchLog_receiptImageId_fkey" FOREIGN KEY ("receiptImageId") REFERENCES "ReceiptImage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

