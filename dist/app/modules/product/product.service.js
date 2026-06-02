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
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductService = void 0;
const paginationHelper_1 = require("../../../helpers/paginationHelper");
const prisma_1 = __importDefault(require("../../../shared/prisma"));
const generateSlug_1 = require("../../../utils/generateSlug");
const imageOptimizer_1 = require("../../../utils/imageOptimizer");
const product_constant_1 = require("./product.constant");
const ApiError_1 = __importDefault(require("../../errors/ApiError"));
const http_status_codes_1 = require("http-status-codes");
const createProduct = (req) => __awaiter(void 0, void 0, void 0, function* () {
    const data = req.body;
    console.log("Data : ", data);
    // ============= generate slug automatically ================//
    const slug = yield (0, generateSlug_1.generateUniqueSlug)(data.name);
    const productFolder = `products/${slug}`;
    //============= Access files from request ===================//
    const files = req.galleryFiles; // already set in middleware
    const thumbnailFile = req.thumbnailImage;
    const sizeGuidFile = req.sizeGuidImage;
    // ========== Parallel image optimization ==========
    const imagePromises = [];
    if (thumbnailFile)
        imagePromises.push((0, imageOptimizer_1.optimizeAndSaveImage)(thumbnailFile, productFolder));
    if (sizeGuidFile)
        imagePromises.push((0, imageOptimizer_1.optimizeAndSaveImage)(sizeGuidFile, productFolder));
    if (files === null || files === void 0 ? void 0 : files.length)
        files.forEach((file) => imagePromises.push((0, imageOptimizer_1.optimizeAndSaveImage)(file, productFolder)));
    const filenames = yield Promise.all(imagePromises);
    let idx = 0;
    //=================== Process images =======================//
    const thumbnailUrl = thumbnailFile
        ? `/uploads/${productFolder}/${filenames[idx++]}`
        : null;
    const sizeGuidUrl = sizeGuidFile
        ? `/uploads/${productFolder}/${filenames[idx++]}`
        : null;
    const imageUrls = (files === null || files === void 0 ? void 0 : files.length)
        ? filenames.slice(idx).map((f) => `/uploads/${productFolder}/${f}`)
        : [];
    // ===== Process discounts =====
    return prisma_1.default.product.create({
        data: {
            name: data.name,
            slug,
            sku: data.sku,
            regularPrice: data.regularPrice,
            salePrice: data.salePrice,
            stockQuantity: data.stockQuantity || 0,
            stockStatus: data.stockStatus || "IN_STOCK",
            shortDescription: data.shortDescription,
            fullDescription: data.fullDescription,
            thumbnailImage: thumbnailUrl,
            sizeGuidImage: sizeGuidUrl,
            // ====== Images ======
            images: {
                create: imageUrls.map((url) => ({ url })),
            },
            // ===== Categories =====
            categories: data.categories
                ? {
                    create: data.categories.map((category) => ({
                        category: {
                            connectOrCreate: {
                                where: { id: category },
                                create: { id: category, name: category },
                            },
                        },
                    })),
                }
                : undefined,
            // ===== SubCategories =====
            subCategories: data.subCategories
                ? {
                    create: data.subCategories.map((subCategory) => {
                        if (typeof subCategory === "string") {
                            return {
                                subCategory: {
                                    connectOrCreate: {
                                        where: { id: subCategory },
                                        create: { id: subCategory, name: subCategory },
                                    },
                                },
                            };
                        }
                        else {
                            // it's an object with id, name, parentId
                            return {
                                subCategory: {
                                    connectOrCreate: {
                                        where: { id: subCategory.id },
                                        create: {
                                            id: subCategory.id,
                                            name: subCategory.name,
                                            parentId: subCategory.parentId || null,
                                        },
                                    },
                                },
                            };
                        }
                    }),
                }
                : undefined,
            // ===== Variants =====
            variants: data.variants
                ? {
                    create: data.variants.map((variant) => {
                        var _a;
                        return ({
                            color: variant.color,
                            size: variant.size,
                            quantity: (_a = variant.quantity) !== null && _a !== void 0 ? _a : 0,
                        });
                    }),
                }
                : undefined,
            // ===== Tags =====
            tags: data.tags
                ? {
                    connectOrCreate: data.tags.map((tagName) => ({
                        where: { name: tagName },
                        create: { name: tagName },
                    })),
                }
                : undefined,
            // ===== Additional Info =====
            additionalInformation: data.additionalInformation
                ? {
                    create: data.additionalInformation.map((info) => ({
                        label: info.label,
                        value: info.value,
                    })),
                }
                : undefined,
        },
        include: {
            categories: true,
            subCategories: true,
            variants: true,
            images: true,
            additionalInformation: true,
            tags: true,
            discount: true,
        },
    });
});
const getProducts = (params, options) => __awaiter(void 0, void 0, void 0, function* () {
    const { page, limit, skip, sortBy, sortOrder } = paginationHelper_1.paginationHelper.calculatePagination(options);
    const { searchTerm, category, subCategory, priceRange, color } = params, filterData = __rest(params, ["searchTerm", "category", "subCategory", "priceRange", "color"]);
    const andConditions = [];
    if (searchTerm) {
        andConditions.push({
            OR: product_constant_1.productSearchableFields.map((field) => ({
                [field]: {
                    contains: searchTerm,
                    mode: "insensitive",
                },
            })),
        });
    }
    if (category) {
        andConditions.push({
            categories: {
                some: {
                    categoryId: category,
                },
            },
        });
    }
    if (subCategory) {
        andConditions.push({
            subCategories: {
                some: {
                    subCategoryId: subCategory,
                },
            },
        });
    }
    if (priceRange) {
        const [min, max] = priceRange.split("-").map(Number);
        andConditions.push({
            OR: [
                {
                    salePrice: {
                        gte: min,
                        lte: max,
                    },
                },
                {
                    regularPrice: {
                        gte: min,
                        lte: max,
                    },
                },
            ],
        });
    }
    if (color) {
        andConditions.push({
            variants: {
                some: {
                    color: {
                        equals: color,
                        mode: "insensitive",
                    },
                },
            },
        });
    }
    if (Object.keys(filterData).length > 0) {
        andConditions.push({
            AND: Object.keys(filterData).map((key) => ({
                [key]: {
                    equals: filterData[key],
                },
            })),
        });
    }
    const whereCondition = andConditions.length > 0 ? { AND: andConditions } : {};
    const result = yield prisma_1.default.product.findMany({
        skip,
        take: limit,
        orderBy: sortBy ? { [sortBy]: sortOrder || "desc" } : { createdAt: "desc" },
        where: whereCondition,
        include: {
            categories: {
                include: {
                    category: true,
                },
            },
            subCategories: {
                include: {
                    subCategory: true,
                },
            },
            variants: true,
            images: true,
            additionalInformation: true,
            tags: true,
        },
    });
    const total = yield prisma_1.default.product.count({ where: whereCondition });
    return {
        meta: {
            page,
            limit,
            total,
        },
        data: result,
    };
});
const getProductBySlug = (slug) => __awaiter(void 0, void 0, void 0, function* () {
    const product = yield prisma_1.default.product.findUnique({
        where: {
            slug,
        },
        include: {
            categories: true,
            subCategories: true,
            variants: true,
            images: true,
            tags: true,
            additionalInformation: true,
        },
    });
    if (!product) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, "Product not found");
    }
    return product;
});
const deleteProduct = (productId) => __awaiter(void 0, void 0, void 0, function* () {
    //================ 1. Check if product exists ==============//
    const existingProduct = yield prisma_1.default.product.findUnique({
        where: {
            id: productId,
        },
    });
    if (!existingProduct) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, "Product not found");
    }
    //================== 2. Delete product ====================//
    const deletedProduct = yield prisma_1.default.product.delete({
        where: {
            id: productId,
        },
    });
    return deletedProduct;
});
const updateProduct = (slug, req) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const data = req.body;
    // 1. Find existing product
    const existingProduct = yield prisma_1.default.product.findUnique({
        where: { slug },
        include: { images: true },
    });
    if (!existingProduct) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, "Product not found");
    }
    const productFolder = `products/${slug}`;
    // 2. Files from request
    const files = req.galleryFiles;
    const thumbnailFile = req.thumbnailImage;
    const sizeGuidFile = req.sizeGuidImage;
    const imagePromises = [];
    if (thumbnailFile) {
        imagePromises.push((0, imageOptimizer_1.optimizeAndSaveImage)(thumbnailFile, productFolder));
    }
    if (sizeGuidFile) {
        imagePromises.push((0, imageOptimizer_1.optimizeAndSaveImage)(sizeGuidFile, productFolder));
    }
    if (files === null || files === void 0 ? void 0 : files.length) {
        files.forEach((file) => {
            imagePromises.push((0, imageOptimizer_1.optimizeAndSaveImage)(file, productFolder));
        });
    }
    const filenames = yield Promise.all(imagePromises);
    let idx = 0;
    // 3. Thumbnail & Size Guide (keep old if not updated)
    const thumbnailUrl = thumbnailFile
        ? `/uploads/${productFolder}/${filenames[idx++]}`
        : existingProduct.thumbnailImage;
    const sizeGuidUrl = sizeGuidFile
        ? `/uploads/${productFolder}/${filenames[idx++]}`
        : existingProduct.sizeGuidImage;
    // 4. Existing images (keep from DB)
    const existingGalleryUrls = existingProduct.images.map((img) => img.url);
    // 5. New uploaded images
    const newGalleryUrls = (files === null || files === void 0 ? void 0 : files.length)
        ? filenames.slice(idx).map((f) => `/uploads/${productFolder}/${f}`)
        : [];
    // 6. Combined (copy of both)
    const allGalleryUrls = [...existingGalleryUrls, ...newGalleryUrls];
    console.log("allGalleryUrls", allGalleryUrls);
    console.log("newGalleryUrls", newGalleryUrls);
    console.log("files", files);
    // 6. DELETE ONLY RELATIONS (NOT IMAGES)
    yield Promise.all([
        prisma_1.default.productCategory.deleteMany({
            where: { productId: existingProduct.id },
        }),
        prisma_1.default.productSubCategory.deleteMany({
            where: { productId: existingProduct.id },
        }),
        prisma_1.default.variant.deleteMany({
            where: { productId: existingProduct.id },
        }),
        prisma_1.default.additionalInfo.deleteMany({
            where: { productId: existingProduct.id },
        }),
    ]);
    // 7. UPDATE PRODUCT
    const updatedProduct = yield prisma_1.default.product.update({
        where: { slug },
        data: {
            name: (_a = data.name) !== null && _a !== void 0 ? _a : existingProduct.name,
            sku: (_b = data.sku) !== null && _b !== void 0 ? _b : existingProduct.sku,
            regularPrice: (_c = data.regularPrice) !== null && _c !== void 0 ? _c : existingProduct.regularPrice,
            salePrice: (_d = data.salePrice) !== null && _d !== void 0 ? _d : existingProduct.salePrice,
            stockQuantity: (_e = data.stockQuantity) !== null && _e !== void 0 ? _e : existingProduct.stockQuantity,
            stockStatus: (_f = data.stockStatus) !== null && _f !== void 0 ? _f : existingProduct.stockStatus,
            shortDescription: (_g = data.shortDescription) !== null && _g !== void 0 ? _g : existingProduct.shortDescription,
            fullDescription: (_h = data.fullDescription) !== null && _h !== void 0 ? _h : existingProduct.fullDescription,
            thumbnailImage: thumbnailUrl,
            sizeGuidImage: sizeGuidUrl,
            //  ADD NEW IMAGES ONLY (old stay in DB)
            images: allGalleryUrls.length
                ? {
                    create: newGalleryUrls.map((url) => ({
                        url,
                    })),
                }
                : undefined,
            // Categories
            categories: data.categories
                ? {
                    create: data.categories.map((category) => ({
                        category: {
                            connectOrCreate: {
                                where: { id: category },
                                create: {
                                    id: category,
                                    name: category,
                                },
                            },
                        },
                    })),
                }
                : undefined,
            // SubCategories
            subCategories: data.subCategories
                ? {
                    create: data.subCategories.map((subCategory) => {
                        if (typeof subCategory === "string") {
                            return {
                                subCategory: {
                                    connectOrCreate: {
                                        where: {
                                            id: subCategory,
                                        },
                                        create: {
                                            id: subCategory,
                                            name: subCategory,
                                        },
                                    },
                                },
                            };
                        }
                        return {
                            subCategory: {
                                connectOrCreate: {
                                    where: {
                                        id: subCategory.id,
                                    },
                                    create: {
                                        id: subCategory.id,
                                        name: subCategory.name,
                                        parentId: subCategory.parentId || null,
                                    },
                                },
                            },
                        };
                    }),
                }
                : undefined,
            // Variants
            variants: data.variants
                ? {
                    create: data.variants.map((variant) => {
                        var _a;
                        return ({
                            color: variant.color,
                            size: variant.size,
                            quantity: (_a = variant.quantity) !== null && _a !== void 0 ? _a : 0,
                        });
                    }),
                }
                : undefined,
            // Tags
            tags: data.tags
                ? {
                    set: [],
                    connectOrCreate: data.tags.map((tagName) => ({
                        where: { name: tagName },
                        create: { name: tagName },
                    })),
                }
                : undefined,
            // Additional Info
            additionalInformation: data.additionalInformation
                ? {
                    create: data.additionalInformation.map((info) => ({
                        label: info.label,
                        value: info.value,
                    })),
                }
                : undefined,
        },
        include: {
            categories: true,
            subCategories: true,
            variants: true,
            images: true,
            additionalInformation: true,
            tags: true,
        },
    });
    return updatedProduct;
});
const getBestSellingProducts = () => __awaiter(void 0, void 0, void 0, function* () {
    // ===== GET TOP SELLING PRODUCTS =====
    const bestSelling = yield prisma_1.default.orderItem.groupBy({
        by: ["productId"],
        _sum: {
            quantity: true,
        },
        orderBy: {
            _sum: {
                quantity: "desc",
            },
        },
        take: 5,
    });
    const productIds = bestSelling.map((item) => item.productId);
    // ===== FETCH PRODUCT DETAILS =====
    const products = yield prisma_1.default.product.findMany({
        where: {
            id: {
                in: productIds,
            },
        },
        include: {
            categories: true,
            subCategories: true,
            variants: true,
            images: true,
            additionalInformation: true,
            tags: true,
        },
    });
    // ===== ATTACH SOLD QUANTITY & MAINTAIN ORDER =====
    const sortedProducts = bestSelling.map((item) => {
        const product = products.find((product) => product.id === item.productId);
        return Object.assign(Object.assign({}, product), { soldQuantity: item._sum.quantity || 0 });
    });
    return sortedProducts;
});
const getNewArrivalProducts = () => __awaiter(void 0, void 0, void 0, function* () {
    const products = yield prisma_1.default.product.findMany({
        orderBy: {
            createdAt: "desc",
        },
        take: 5,
        include: {
            categories: true,
            subCategories: true,
            variants: true,
            images: true,
            additionalInformation: true,
            tags: true,
        },
    });
    return products;
});
const getRelatedProducts = (productId) => __awaiter(void 0, void 0, void 0, function* () {
    // 1️ Get current product
    const currentProduct = yield prisma_1.default.product.findUnique({
        where: { id: productId },
        include: {
            categories: true,
            subCategories: true,
        },
    });
    if (!currentProduct) {
        throw new ApiError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, "Product not found");
    }
    const categoryIds = currentProduct.categories.map((c) => c.categoryId);
    const subCategoryIds = currentProduct.subCategories.map((s) => s.subCategoryId);
    // 2️ PRIMARY: same category products (strong relevance)
    const categoryRelated = yield prisma_1.default.product.findMany({
        where: {
            id: { not: productId },
            categories: {
                some: {
                    categoryId: { in: categoryIds },
                },
            },
        },
        include: {
            categories: true,
            subCategories: true,
            variants: true,
            images: true,
            additionalInformation: true,
            tags: true,
        },
        take: 8,
        orderBy: {
            createdAt: "desc",
        },
    });
    let relatedProducts = categoryRelated;
    // 3️ Fallback: subcategory if not enough results
    if (relatedProducts.length < 8) {
        const subCategoryRelated = yield prisma_1.default.product.findMany({
            where: {
                id: { not: productId },
                // avoid duplicates from category results
                categories: {
                    none: {
                        categoryId: { in: categoryIds },
                    },
                },
                subCategories: {
                    some: {
                        subCategoryId: { in: subCategoryIds },
                    },
                },
            },
            include: {
                categories: true,
                subCategories: true,
                variants: true,
                images: true,
                additionalInformation: true,
                tags: true,
            },
            take: 8 - relatedProducts.length,
            orderBy: {
                createdAt: "desc",
            },
        });
        relatedProducts = [...relatedProducts, ...subCategoryRelated];
    }
    return relatedProducts;
});
exports.ProductService = {
    createProduct,
    getProducts,
    getProductBySlug,
    deleteProduct,
    updateProduct,
    getBestSellingProducts,
    getNewArrivalProducts,
    getRelatedProducts
};
