import { Prisma } from "@prisma/client";
import { IOptions, paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import { generateUniqueSlug } from "../../../utils/generateSlug";
import { optimizeAndSaveImage } from "../../../utils/imageOptimizer";
import { CreateProductInput } from "./product.interface";
import { Request as ExpressRequest } from "express";
import { productSearchableFields } from "./product.constant";
import ApiError from "../../errors/ApiError";
import { StatusCodes } from "http-status-codes";
import { AIResponse } from "../../../types/express/ai";
import { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { openai } from "../../helper/open-router";

const createProduct = async (
  req: ExpressRequest & { files?: Express.Multer.File[] },
) => {
  const data = req.body as CreateProductInput;

  console.log("Data : ", data);
  // ============= generate slug automatically ================//
  const slug = await generateUniqueSlug(data.name);

  const productFolder = `products/${slug}`;

  //============= Access files from request ===================//
  const files = (req as any).galleryFiles; // already set in middleware
  const thumbnailFile = (req as any).thumbnailImage;
  const sizeGuidFile = (req as any).sizeGuidImage;

  // ========== Parallel image optimization ==========
  const imagePromises: Promise<string>[] = [];

  if (thumbnailFile)
    imagePromises.push(optimizeAndSaveImage(thumbnailFile, productFolder));
  if (sizeGuidFile)
    imagePromises.push(optimizeAndSaveImage(sizeGuidFile, productFolder));
  if (files?.length)
    files.forEach((file: any) =>
      imagePromises.push(optimizeAndSaveImage(file, productFolder)),
    );
  const filenames = await Promise.all(imagePromises);

  let idx = 0;
  //=================== Process images =======================//
  const thumbnailUrl = thumbnailFile
    ? `/uploads/${productFolder}/${filenames[idx++]}`
    : null;
  const sizeGuidUrl = sizeGuidFile
    ? `/uploads/${productFolder}/${filenames[idx++]}`
    : null;
  const imageUrls = files?.length
    ? filenames.slice(idx).map((f) => `/uploads/${productFolder}/${f}`)
    : [];

  // ===== Process discounts =====

  return prisma.product.create({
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
            create: data.subCategories.map((subCategory: any) => {
              if (typeof subCategory === "string") {
                return {
                  subCategory: {
                    connectOrCreate: {
                      where: { id: subCategory },
                      create: { id: subCategory, name: subCategory },
                    },
                  },
                };
              } else {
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
            create: data.variants.map((variant) => ({
              color: variant.color,
              size: variant.size,
              quantity: variant.quantity ?? 0,
            })),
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
};
const getProducts = async (params: any, options: IOptions) => {
  const { page, limit, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const {
    searchTerm,
    category,
    subCategory,
    priceRange,
    color,
    ...filterData
  } = params;

  const andConditions: Prisma.ProductWhereInput[] = [];
  if (searchTerm) {
    andConditions.push({
      OR: productSearchableFields.map((field) => ({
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
    const [min, max] = (priceRange as string).split("-").map(Number);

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
          equals: (filterData as any)[key],
        },
      })),
    });
  }

  const whereCondition: Prisma.ProductWhereInput =
    andConditions.length > 0 ? { AND: andConditions } : {};
  const result = await prisma.product.findMany({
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
  const total = await prisma.product.count({ where: whereCondition });
  return {
    meta: {
      page,
      limit,
      total,
    },
    data: result,
  };
};

const getProductBySlug = async (slug: string) => {
  const product = await prisma.product.findUnique({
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
    throw new ApiError(StatusCodes.NOT_FOUND, "Product not found");
  }

  return product;
};

const deleteProduct = async (productId: string) => {
  //================ 1. Check if product exists ==============//
  const existingProduct = await prisma.product.findUnique({
    where: {
      id: productId,
    },
  });

  if (!existingProduct) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Product not found");
  }

  //================== 2. Delete product ====================//
  const deletedProduct = await prisma.product.delete({
    where: {
      id: productId,
    },
  });

  return deletedProduct;
};

const updateProduct = async (
  slug: string,
  req: ExpressRequest & { files?: Express.Multer.File[] },
) => {
  const data = req.body as Partial<CreateProductInput>;

  // 1. Find existing product
  const existingProduct = await prisma.product.findUnique({
    where: { slug },
    include: { images: true },
  });

  if (!existingProduct) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Product not found");
  }

  const productFolder = `products/${slug}`;

  // 2. Files from request
  const files = (req as any).galleryFiles;
  const thumbnailFile = (req as any).thumbnailImage;
  const sizeGuidFile = (req as any).sizeGuidImage;

  const imagePromises: Promise<string>[] = [];

  if (thumbnailFile) {
    imagePromises.push(optimizeAndSaveImage(thumbnailFile, productFolder));
  }

  if (sizeGuidFile) {
    imagePromises.push(optimizeAndSaveImage(sizeGuidFile, productFolder));
  }

  if (files?.length) {
    files.forEach((file: any) => {
      imagePromises.push(optimizeAndSaveImage(file, productFolder));
    });
  }

  const filenames = await Promise.all(imagePromises);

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
  const newGalleryUrls = files?.length
    ? filenames.slice(idx).map((f) => `/uploads/${productFolder}/${f}`)
    : [];

  // 6. Combined (copy of both)
  const allGalleryUrls = [...existingGalleryUrls, ...newGalleryUrls];
  console.log("allGalleryUrls", allGalleryUrls);
  console.log("newGalleryUrls", newGalleryUrls);
  console.log("files", files);
  // 6. DELETE ONLY RELATIONS (NOT IMAGES)
  await Promise.all([
    prisma.productCategory.deleteMany({
      where: { productId: existingProduct.id },
    }),
    prisma.productSubCategory.deleteMany({
      where: { productId: existingProduct.id },
    }),
    prisma.variant.deleteMany({
      where: { productId: existingProduct.id },
    }),
    prisma.additionalInfo.deleteMany({
      where: { productId: existingProduct.id },
    }),
  ]);

  // 7. UPDATE PRODUCT
  const updatedProduct = await prisma.product.update({
    where: { slug },

    data: {
      name: data.name ?? existingProduct.name,
      sku: data.sku ?? existingProduct.sku,
      regularPrice: data.regularPrice ?? existingProduct.regularPrice,
      salePrice: data.salePrice ?? existingProduct.salePrice,
      stockQuantity: data.stockQuantity ?? existingProduct.stockQuantity,
      stockStatus: data.stockStatus ?? existingProduct.stockStatus,
      shortDescription:
        data.shortDescription ?? existingProduct.shortDescription,
      fullDescription: data.fullDescription ?? existingProduct.fullDescription,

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
            create: data.variants.map((variant) => ({
              color: variant.color,
              size: variant.size,
              quantity: variant.quantity ?? 0,
            })),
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
};

const getBestSellingProducts = async () => {
  // ===== GET TOP SELLING PRODUCTS =====
  const bestSelling = await prisma.orderItem.groupBy({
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
  const products = await prisma.product.findMany({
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

    return {
      ...product,
      soldQuantity: item._sum.quantity || 0,
    };
  });

  return sortedProducts;
};

const getNewArrivalProducts = async () => {
  const products = await prisma.product.findMany({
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
};

const getRelatedProducts = async (productId: string) => {
  // 1️ Get current product
  const currentProduct = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      categories: true,
      subCategories: true,
    },
  });

  if (!currentProduct) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Product not found");
  }

  const categoryIds = currentProduct.categories.map((c) => c.categoryId);

  const subCategoryIds = currentProduct.subCategories.map(
    (s) => s.subCategoryId,
  );

  // 2️ PRIMARY: same category products (strong relevance)
  const categoryRelated = await prisma.product.findMany({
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
    const subCategoryRelated = await prisma.product.findMany({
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
};

const getAISuggestion = async (
    searchIntent: string,
    history: { type: "user" | "ai"; text: string }[] = []
) => {
    try {
        // 1️ Fetch all products
        const products = await prisma.product.findMany({
            include: {
                categories: { include: { category: true } },
                subCategories: { include: { subCategory: true } },
                variants: true,
                images: true,
                tags: true,
                additionalInformation: true,
            },
        });

        if (!products.length) {
            return {
                message: "No products available right now.",
                reasoning: "",
                products: [],
            };
        }

        // 2️ Map chat history
        const chatHistory: ChatCompletionMessageParam[] = history.map((msg) => ({
            role: msg.type === "user" ? "user" : "assistant",
            content: msg.text,
        }));

        // 3️ Build AI messages
        const messages: ChatCompletionMessageParam[] = [
            {
                role: "system",
                content: `You are an advanced AI shopping assistant.
                - Understand user intent deeply.
                - If the user is asking about products, ALWAYS suggest products.
                - Extract filters (color, category, price, keywords) if needed.
                - ALWAYS return JSON FORMAT:
                {
                "showProducts": true/false,
                "message": "friendly response",
                "reasoning": "why these products match",
                "filters": {
                    "color": "",
                    "category": "",
                    "minPrice": 0,
                    "maxPrice": 0,
                    "keywords": ""
                }
                }`,
            },
            ...chatHistory,
            { role: "user", content: searchIntent },
        ];

        // 4️ Call OpenAI
        const aiResponse = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            response_format: { type: "json_object" },
            messages,
        });

        const aiText = aiResponse.choices[0]?.message?.content || "{}";

        let aiData: AIResponse & { showProducts?: boolean };
        try {
            aiData = JSON.parse(aiText);
        } catch {
            aiData = { showProducts: false, message: "", reasoning: "", filters: {} };
        }

        // 5️ **Force showProducts = true if query looks like shopping intent**
        const shoppingKeywords = ["buy", "shop", "product", "t-shirt", "shirt", "panjabi", "jeans"];
        const userWantsProducts =
            aiData.showProducts || shoppingKeywords.some((kw) =>
                searchIntent.toLowerCase().includes(kw.toLowerCase())
            );

        const { filters = {}, message, reasoning } = aiData;

        // 6️ Filter products
        let filteredProducts: typeof products = [];

        if (userWantsProducts) {
            filteredProducts = products
                .map((p) => {
                    const price = p.salePrice ?? p.regularPrice ?? 0;
                    let score = 0;

                    const matchesColor = filters.color
                        ? p.variants?.some((v) =>
                            v.color?.toLowerCase().includes(filters.color!.toLowerCase())
                        )
                        : true;
                    const matchesCategory = filters.category
                        ? p.categories?.some((c) =>
                            c.category.name.toLowerCase().includes(filters.category!.toLowerCase())
                        )
                        : true;
                    const matchesKeyword = filters.keywords
                        ? p.name.toLowerCase().includes(filters.keywords.toLowerCase())
                        : true;
                    const matchesPrice =
                        (!filters.minPrice || price >= filters.minPrice) &&
                        (!filters.maxPrice || price <= filters.maxPrice);

                    // Score calculation (optional)
                    if (matchesColor && filters.color) score += 3;
                    if (matchesCategory && filters.category) score += 3;
                    if (matchesKeyword && filters.keywords) score += 2;
                    if (filters.maxPrice) score += 1;

                    return { ...p, matchesColor, matchesCategory, matchesKeyword, matchesPrice, score };
                })
                // Include products that **match at least one filter** OR **if all filters empty**
                .filter((p) =>
                    (filters.color || filters.category || filters.keywords || filters.minPrice || filters.maxPrice)
                        ? p.matchesColor || p.matchesCategory || p.matchesKeyword || p.matchesPrice
                        : true
                )
                .sort((a, b) => b.score - a.score)
                .slice(0, 6);

            // Fallback: if no products match, show top 6 anyway
            if (filteredProducts.length === 0) filteredProducts = products.slice(0, 6);
        }

        return {
            message: message || "Here are some products for you ",
            reasoning: reasoning || "These products best match your request.",
            products: filteredProducts,
        };
    } catch (error: any) {
        console.error("AI Suggestion Error:", error);
        throw new Error("Failed to fetch AI suggestions");
    }
};


export const ProductService = {
  createProduct,
  getProducts,
  getProductBySlug,
  deleteProduct,
  updateProduct,
  getBestSellingProducts,
  getNewArrivalProducts,
  getRelatedProducts,
  getAISuggestion
};
