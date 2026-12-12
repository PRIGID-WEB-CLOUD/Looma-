import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Share2,
  ShoppingBag,
  Store,
  Tag,
} from 'lucide-react';
import type {
  CartItem,
  CheckoutPaymentConfig,
  CommerceProxyStatus,
  MarketplaceOrder,
  PaymentMethod,
  PaymentProviderId,
  ProductVariant,
} from '../types/marketplace';
import type { BusinessProfile } from '../types/business';
import type { UserProfile } from '../types/social';
import {
  createMarketplaceOrderRecord,
  createUpstreamOfflineOrder,
  fetchCommerceProxyStatus,
  fetchPublicProductDetail,
  fetchStoreCheckoutConfig,
  submitUpstreamProxyCheckout,
  validateUpstreamCoupon,
  type PublicProductDetailResult,
  type ValidatedCommerceCoupon,
} from '../services/commerce';
import { formatCurrencyCents } from '../services/marketplaceCatalogAssets';
import { resolveCountryOption } from '../utils/countries';
import {
  addProductToMarketplaceBag,
  calculateMarketplaceShippingCents,
  computeMarketplaceCheckoutTotalCents,
  computeMarketplaceCouponDiscountCents,
  createCheckoutAttemptKey,
  getProductBagQuantity,
  isMeaningfulMarketplaceLocation,
  readMarketplaceBag,
  resolveCheckoutContactDefaults,
  resolveListingImages,
  saveLocalPreviewOrder,
  validateCheckoutPhone,
  writeMarketplaceBag,
} from '../utils/marketplaceLogic';
import {
  MarketplaceCheckoutView,
  type ConfirmedCheckoutOrderSummary,
} from './MarketplaceCheckoutView';
import {
  enrichOrderWithStore,
  shouldFallbackToLegacyFirestoreStore,
} from '../utils/paymentHardeningLogic';
import { OrderReceiptModal } from './OrderReceiptModal';
import { LoomaMapsProvider, ProductStoreLocationMap } from './MarketplaceMaps';
import { VerifiedBadge } from './VerifiedBadge';

const PENDING_COMMERCE_CHECKOUT_KEY = 'looma_pending_commerce_checkout_v1';

interface ProductDetailPageProps {
  productId: string;
  currentProfile: UserProfile;
  accountEmail?: string | null;
  isAuthorized: boolean;
  isFirebaseBacked?: boolean;
  onBack: () => void;
  onViewOrders?: () => void;
  onRequireAuth: () => void;
  onOpenBusinessProfile: (slug: string) => void;
  onMessageSeller: (
    sellerUid: string,
    initialMessage?: string,
    listingContext?: {
      id: string;
      title: string;
      priceFormatted: string;
      storeName?: string;
      storeSlug?: string;
    }
  ) => Promise<void> | void;
  onMessageBusiness?: (
    businessProfile: BusinessProfile,
    initialMessage?: string,
    listingContext?: {
      id: string;
      title: string;
      priceFormatted: string;
      imageUrl?: string;
      priceCents?: number;
      currency?: string;
      storeSlug?: string;
    }
  ) => Promise<void> | void;
  onCheckoutOpenChange?: (open: boolean) => void;
}

export function ProductDetailPage({
  productId,
  currentProfile,
  accountEmail = null,
  isAuthorized,
  isFirebaseBacked = true,
  onBack,
  onViewOrders,
  onRequireAuth,
  onOpenBusinessProfile,
  onMessageSeller,
  onMessageBusiness,
  onCheckoutOpenChange,
}: ProductDetailPageProps) {
  const [detail, setDetail] = useState<PublicProductDetailResult | null>(null);
  const [proxyStatus, setProxyStatus] = useState<CommerceProxyStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [shareCopied, setShareCopied] = useState(false);
  const [showStoreMap, setShowStoreMap] = useState(false);
  const [storeLogoFailed, setStoreLogoFailed] = useState(false);
  useEffect(() => {
    setStoreLogoFailed(false);
  }, [detail?.businessProfile?.logoUrl, detail?.store?.logoUrl]);

  // Dedicated full-page checkout state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  useEffect(() => {
    onCheckoutOpenChange?.(checkoutOpen);
    return () => onCheckoutOpenChange?.(false);
  }, [checkoutOpen, onCheckoutOpenChange]);

  const initialContactDefaults = useMemo(
    () =>
      resolveCheckoutContactDefaults({
        profile: isAuthorized ? currentProfile : null,
        accountEmail,
        fallbackCountryCode: 'GH',
        resolveCountry: resolveCountryOption,
      }),
    [isAuthorized, currentProfile, accountEmail]
  );
  const [shippingName, setShippingName] = useState(initialContactDefaults.shippingName);
  const shippingNameTouchedRef = useRef(false);
  const [checkoutEmail, setCheckoutEmail] = useState(initialContactDefaults.email);
  const checkoutEmailTouchedRef = useRef(false);
  const [shippingPhone, setShippingPhone] = useState(initialContactDefaults.phone);
  const shippingPhoneTouchedRef = useRef(false);
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState(initialContactDefaults.city);
  const shippingCityTouchedRef = useRef(false);
  const [shippingCountry, setShippingCountry] = useState(initialContactDefaults.countryCode);
  const shippingCountryTouchedRef = useRef(false);

  useEffect(() => {
    if (!isAuthorized) return;
    const nextDefaults = resolveCheckoutContactDefaults({
      profile: currentProfile,
      accountEmail,
      fallbackCountryCode: 'GH',
      resolveCountry: resolveCountryOption,
    });
    if (!shippingNameTouchedRef.current && nextDefaults.shippingName) {
      setShippingName(nextDefaults.shippingName);
    }
    if (!checkoutEmailTouchedRef.current && nextDefaults.email) {
      setCheckoutEmail(nextDefaults.email);
    }
    if (!shippingPhoneTouchedRef.current && nextDefaults.phone) {
      setShippingPhone(nextDefaults.phone);
    }
    if (!shippingCityTouchedRef.current && nextDefaults.city) {
      setShippingCity(nextDefaults.city);
    }
    if (!shippingCountryTouchedRef.current && nextDefaults.countryCode) {
      setShippingCountry(nextDefaults.countryCode);
    }
  }, [isAuthorized, currentProfile, accountEmail]);

  const [shippingState, setShippingState] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [checkoutConfig, setCheckoutConfig] = useState<CheckoutPaymentConfig | null>(null);
  const [checkoutConfigLoading, setCheckoutConfigLoading] = useState(false);
  const [checkoutConfigError, setCheckoutConfigError] = useState<string | null>(null);
  const [checkoutConfigReloadSeq, setCheckoutConfigReloadSeq] = useState(0);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProviderId | undefined>(undefined);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedCommerceCoupon | null>(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitInFlightRef = useRef(false);
  const checkoutAttemptKeyRef = useRef<string>(createCheckoutAttemptKey('ord'));
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedCheckoutOrderSummary | null>(null);
  const [codConfirmed, setCodConfirmed] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<MarketplaceOrder | null>(null);
  const [bagItems, setBagItems] = useState<CartItem[]>(() =>
    readMarketplaceBag(currentProfile.uid)
  );
  const [bagNotice, setBagNotice] = useState<string | null>(null);

  useEffect(() => {
    setBagItems(readMarketplaceBag(currentProfile.uid));
  }, [currentProfile.uid]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDetail(null);
    setActiveImageIndex(0);
    setSelectedVariantId('');
    setQuantity(1);
    setCheckoutOpen(false);
    setConfirmedOrder(null);
    setCheckoutError(null);
    setCheckoutConfig(null);
    setCheckoutConfigLoading(false);
    setCheckoutConfigError(null);
    setSelectedProvider(undefined);
    setCouponInput('');
    setAppliedCoupon(null);
    setCouponError(null);

    void Promise.all([
      fetchPublicProductDetail(productId),
      fetchCommerceProxyStatus(),
    ]).then(([loadedDetail, status]) => {
      if (!active) return;
      setDetail(loadedDetail);
      setProxyStatus(status);
      if (loadedDetail && loadedDetail.variants.length > 0) {
        const firstAvailable =
          loadedDetail.variants.find((v) => v.stock > 0) || loadedDetail.variants[0];
        setSelectedVariantId(firstAvailable.id);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [productId, isFirebaseBacked]);

  useEffect(() => {
    if (!proxyStatus?.upstreamConfigured || !detail) {
      setCheckoutConfig(null);
      setCheckoutConfigLoading(false);
      setCheckoutConfigError(null);
      setSelectedProvider(undefined);
      return;
    }

    const targetStoreId = (
      detail.store.externalStoreId ||
      detail.store.id ||
      detail.product.storeId ||
      ''
    ).trim();
    const targetSlug = (detail.store.slug || detail.product.storeSlug || '').trim();
    const targetBusinessProfileId = (
      detail.businessProfile?.id ||
      detail.store.businessProfileId ||
      detail.product.businessProfileId ||
      ''
    ).trim();

    if (!targetStoreId && !targetSlug && !targetBusinessProfileId) {
      setCheckoutConfig(null);
      setCheckoutConfigLoading(false);
      setCheckoutConfigError(null);
      setSelectedProvider(undefined);
      return;
    }

    let active = true;
    setCheckoutConfigLoading(true);
    setCheckoutConfigError(null);

    void fetchStoreCheckoutConfig(targetStoreId, {
      forceRefresh: checkoutConfigReloadSeq > 0,
      storeSlug: targetSlug || undefined,
      businessProfileId: targetBusinessProfileId || undefined,
    })
      .then((cfg) => {
        if (!active) return;
        setCheckoutConfig(cfg);
        setCheckoutConfigLoading(false);
        if (!cfg) {
          setCheckoutConfigError(
            'Could not load active payment gateways for this storefront. Tap Retry or choose another payment method.'
          );
          setSelectedProvider(undefined);
          return;
        }
        if (cfg.activeProviders.length > 0) {
          setSelectedProvider(cfg.activeProvider || cfg.activeProviders[0].provider);
          if (isFirebaseBacked) {
            setPaymentMethod('card');
          }
        } else {
          setSelectedProvider(undefined);
          setPaymentMethod('cod');
        }
      })
      .catch(() => {
        if (!active) return;
        setCheckoutConfig(null);
        setCheckoutConfigLoading(false);
        setCheckoutConfigError(
          'Could not load active payment gateways for this storefront. Tap Retry or choose another payment method.'
        );
        setSelectedProvider(undefined);
      });

    return () => {
      active = false;
    };
  }, [
    proxyStatus?.upstreamConfigured,
    detail,
    isFirebaseBacked,
    checkoutConfigReloadSeq,
  ]);

  const selectedVariant: ProductVariant | null = useMemo(() => {
    if (!detail || detail.variants.length === 0) return null;
    return detail.variants.find((v) => v.id === selectedVariantId) || detail.variants[0];
  }, [detail, selectedVariantId]);

  const effectivePriceCents = useMemo(() => {
    if (!detail) return 0;
    if (selectedVariant && typeof selectedVariant.priceCents === 'number') {
      return selectedVariant.priceCents;
    }
    return detail.product.priceCents;
  }, [detail, selectedVariant]);

  const availableStock = useMemo(() => {
    if (!detail) return 0;
    if (selectedVariant) return Math.max(0, selectedVariant.stock);
    return Math.max(0, detail.product.stock);
  }, [detail, selectedVariant]);

  useEffect(() => {
    if (availableStock > 0 && quantity > availableStock) {
      setQuantity(availableStock);
    }
  }, [availableStock, quantity]);

  const gallery = useMemo(() => {
    if (!detail) return [];
    return resolveListingImages(detail.product);
  }, [detail]);

  // Re-validate applied coupon if quantity or variant changes
  const appliedCouponCode = appliedCoupon?.code || null;
  useEffect(() => {
    if (!appliedCouponCode || !detail || !isAuthorized || !proxyStatus?.upstreamConfigured) {
      return;
    }
    let cancelled = false;
    const upstreamStoreId = detail.store.externalStoreId || detail.store.id;
    validateUpstreamCoupon({
      storeId: upstreamStoreId,
      code: appliedCouponCode,
      items: [
        {
          productId: detail.product.id,
          ...(selectedVariant?.id ? { variantId: selectedVariant.id } : {}),
          quantity,
        },
      ],
    })
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.coupon) {
          setAppliedCoupon(res.coupon);
          setCouponError(null);
        } else {
          setAppliedCoupon(null);
          setCouponError(res.error || 'Promo code is no longer valid for this order.');
        }
      })
      .catch(() => {
        // Keep current coupon; server validates on order submit
      });

    return () => {
      cancelled = true;
    };
  }, [
    appliedCouponCode,
    detail?.product.id,
    detail?.store.externalStoreId,
    detail?.store.id,
    isAuthorized,
    proxyStatus?.upstreamConfigured,
    quantity,
    selectedVariant?.id,
  ]);

  const handleApplyCoupon = async () => {
    if (!detail) return;
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setCouponError('Enter a promo code to apply.');
      return;
    }
    if (!isAuthorized) {
      onRequireAuth();
      return;
    }
    if (!proxyStatus?.upstreamConfigured) {
      setCouponError('Promo codes require a live Commerce storefront connection.');
      return;
    }
    setCouponValidating(true);
    setCouponError(null);
    try {
      const upstreamStoreId = detail.store.externalStoreId || detail.store.id;
      const res = await validateUpstreamCoupon({
        storeId: upstreamStoreId,
        code: trimmed,
        items: [
          {
            productId: detail.product.id,
            ...(selectedVariant?.id ? { variantId: selectedVariant.id } : {}),
            quantity,
          },
        ],
      });
      if (res.ok && res.coupon) {
        checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
        setAppliedCoupon(res.coupon);
        setCouponInput(res.coupon.code);
        setCouponError(null);
      } else {
        setAppliedCoupon(null);
        setCouponError(res.error || 'Coupon code is invalid or expired.');
      }
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRemoveCoupon = () => {
    checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
    setAppliedCoupon(null);
    setCouponError(null);
    setCouponInput('');
  };

  const handleShare = async () => {
    if (!detail || typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}/marketplace/product/${encodeURIComponent(detail.product.id)}`;
    const shareText = `${detail.product.title} · ${formatCurrencyCents(effectivePriceCents, detail.product.currency)} on Looma Marketplace`;
    try {
      if (navigator.share) {
        await navigator.share({ title: detail.product.title, text: shareText, url: shareUrl });
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2500);
      }
    } catch {
      // Ignore cancelled share
    }
  };

  const handleAddToBag = () => {
    if (!detail || availableStock <= 0) return;
    const variantLabel = selectedVariant
      ? [selectedVariant.size, selectedVariant.color].filter(Boolean).join(' / ')
      : undefined;
    const res = addProductToMarketplaceBag(
      bagItems,
      {
        id: detail.product.id,
        storeId: detail.store.id,
        storeName: detail.businessProfile?.displayName || detail.store.name,
        title: detail.product.title,
        priceCents: effectivePriceCents,
        currency: detail.product.currency,
        imageUrl: gallery[0] || detail.product.imageUrl,
        stock: availableStock,
      },
      quantity,
      {
        variantId: selectedVariant?.id,
        variantLabel,
      }
    );
    setBagItems(res.items);
    writeMarketplaceBag(currentProfile.uid, res.items);
    setBagNotice(
      res.switchedStore
        ? `Bag switched to ${detail.businessProfile?.displayName || detail.store.name} (orders are placed per storefront).`
        : null
    );
  };

  const handleOpenCheckout = () => {
    if (!isAuthorized) {
      onRequireAuth();
      return;
    }
    checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
    setCheckoutError(null);
    setConfirmedOrder(null);
    setCheckoutOpen(true);
  };

  const handleMessageBusiness = () => {
    if (!detail) return;
    if (!isAuthorized) {
      onRequireAuth();
      return;
    }
    const priceFormatted = formatCurrencyCents(effectivePriceCents, detail.product.currency);
    const defaultQuestion = `Hi, is "${detail.product.title}" still available?`;
    const resolvedBpId =
      detail.businessProfile?.id ||
      detail.store.businessProfileId ||
      detail.product.businessProfileId ||
      '';
    if ((detail.businessProfile || resolvedBpId) && onMessageBusiness) {
      const fullBp: BusinessProfile = detail.businessProfile
        ? {
            ...detail.businessProfile,
            bio: detail.store.tagline || '',
            bannerUrl: detail.store.bannerUrl || '',
            currency: detail.store.currency || detail.product.currency || 'USD',
            status: 'ACTIVE',
            followersCount: 0,
            createdAtMs: detail.store.createdAtMs || 0,
            updatedAtMs: detail.store.updatedAtMs || 0,
          }
        : {
            id: resolvedBpId,
            ownerUid: detail.store.ownerUid || detail.product.ownerUid || '',
            displayName: detail.store.name,
            slug: detail.store.slug || detail.product.storeSlug || detail.store.id,
            category: detail.store.category || detail.product.category || 'General',
            bio: detail.store.tagline || '',
            logoUrl: detail.store.logoUrl || '',
            bannerUrl: detail.store.bannerUrl || '',
            location: detail.store.location || detail.product.location || '',
            verified: Boolean(detail.store.verified),
            commerceStoreId: detail.store.externalStoreId || detail.store.id,
            commerceStoreSlug: detail.store.slug || detail.product.storeSlug,
            currency: detail.store.currency || detail.product.currency || 'USD',
            status: 'ACTIVE',
            followersCount: 0,
            createdAtMs: detail.store.createdAtMs || 0,
            updatedAtMs: detail.store.updatedAtMs || 0,
          };
      void onMessageBusiness(fullBp, defaultQuestion, {
        id: detail.product.id,
        title: detail.product.title,
        priceFormatted,
        imageUrl: gallery[0] || detail.product.imageUrl,
        priceCents: effectivePriceCents,
        currency: detail.product.currency,
        storeSlug: detail.store.slug || detail.product.storeSlug,
      });
      return;
    }
    const targetUid =
      detail.businessProfile?.ownerUid || detail.store.ownerUid || detail.product.ownerUid;
    if (!targetUid) return;
    void onMessageSeller(targetUid, defaultQuestion, {
      id: detail.product.id,
      title: detail.product.title,
      priceFormatted,
      storeName: detail.store.name,
      storeSlug: detail.store.slug || detail.product.storeSlug,
    });
  };

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || submitting) return;
    if (!detail) return;
    if (!isAuthorized) {
      onRequireAuth();
      return;
    }
    if (availableStock < quantity || availableStock <= 0) {
      setCheckoutError('This item does not have enough stock available.');
      return;
    }
    if (
      !shippingName.trim() ||
      !shippingPhone.trim() ||
      !shippingAddress.trim() ||
      !shippingCity.trim() ||
      !shippingCountry.trim()
    ) {
      setCheckoutError('Please fill in all recipient, delivery address, and country fields.');
      return;
    }

    const phoneError = validateCheckoutPhone(shippingPhone);
    if (phoneError) {
      setCheckoutError(phoneError);
      return;
    }

    const resolvedCheckoutEmail = checkoutEmail.trim().toLowerCase();
    if (!resolvedCheckoutEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedCheckoutEmail)) {
      setCheckoutError('Please enter a valid email address for your order and payment receipt.');
      return;
    }

    const countryMeta = resolveCountryOption(shippingCountry);
    const countryName = countryMeta?.name || shippingCountry.trim();
    const countryCode = countryMeta?.code || shippingCountry.trim().toUpperCase();

    const subtotalCents = effectivePriceCents * quantity;
    const shippingCents = calculateMarketplaceShippingCents(
      subtotalCents,
      detail.product.currency,
      countryCode
    );
    const couponDiscountCents = computeMarketplaceCouponDiscountCents(
      subtotalCents,
      appliedCoupon
    );
    const totalCents = computeMarketplaceCheckoutTotalCents(
      subtotalCents,
      shippingCents,
      couponDiscountCents
    );
    const variantLabel = selectedVariant
      ? [selectedVariant.size, selectedVariant.color].filter(Boolean).join(' / ')
      : undefined;

    const item: CartItem = {
      productId: detail.product.id,
      variantId: selectedVariant?.id,
      variantLabel,
      sku: selectedVariant?.sku || detail.product.sku,
      planPeriod: detail.product.planPeriod || 'lifetime',
      storeId: detail.store.id,
      storeName: detail.businessProfile?.displayName || detail.store.name,
      title: variantLabel ? `${detail.product.title} (${variantLabel})` : detail.product.title,
      priceCents: effectivePriceCents,
      currency: detail.product.currency,
      imageUrl: gallery[0] || detail.product.imageUrl,
      quantity,
      maxStock: availableStock,
    };

    submitInFlightRef.current = true;
    setSubmitting(true);
    setCheckoutError(null);
    const idempotencyKey = checkoutAttemptKeyRef.current;
    try {
      if (paymentMethod === 'card' && isFirebaseBacked && proxyStatus?.upstreamConfigured) {
        const upstreamStoreId = detail.store.externalStoreId || detail.store.id;
        const res = await submitUpstreamProxyCheckout({
          storeId: upstreamStoreId,
          items: [item],
          shippingName,
          shippingPhone,
          shippingAddress,
          shippingCity,
          shippingCountry: countryName,
          shippingCountryCode: countryCode,
          shippingState,
          shippingPostalCode,
          shippingCents,
          note: orderNote,
          paymentMethod,
          provider: selectedProvider,
          customerEmail: resolvedCheckoutEmail,
          currency: detail.product.currency,
          couponCode: appliedCoupon?.code,
          idempotencyKey,
        });
        if (!res.ok || !res.checkoutUrl) {
          const failureReason =
            res.error || 'Payment gateway did not return a checkout URL. Try another payment method.';
          setCheckoutError(failureReason);
          setSubmitting(false);
          return;
        }
        if (res.checkoutUrl && typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem(
              PENDING_COMMERCE_CHECKOUT_KEY,
              JSON.stringify({
                storeId: upstreamStoreId,
                storeName: item.storeName,
                clearBag: false,
                createdAtMs: Date.now(),
              })
            );
          } catch {
            // ignore sessionStorage error
          }
          window.location.assign(res.checkoutUrl);
          return;
        }
      }

      if (paymentMethod === 'cod' && !codConfirmed) {
        setCheckoutError('Please check the Cash on Delivery confirmation box before placing your order.');
        return;
      }

      if (isFirebaseBacked && proxyStatus?.upstreamConfigured && (paymentMethod === 'cod' || paymentMethod === 'wallet')) {
        const upstreamStoreId = detail.store.externalStoreId || detail.store.id;
        const offlineRes = await createUpstreamOfflineOrder({
          storeId: upstreamStoreId,
          customerName: shippingName.trim(),
          customerEmail: resolvedCheckoutEmail,
          paymentMethod,
          codConfirmed: paymentMethod === 'cod' ? codConfirmed : undefined,
          shippingCents,
          note: orderNote,
          couponCode: appliedCoupon?.code,
          shippingAddress: {
            name: shippingName.trim(),
            phone: shippingPhone.trim(),
            address: shippingAddress.trim(),
            city: shippingCity.trim(),
            country: countryName,
            countryCode,
            ...(shippingState.trim() ? { state: shippingState.trim() } : {}),
            ...(shippingPostalCode.trim() ? { postalCode: shippingPostalCode.trim() } : {}),
          },
          items: [
            {
              productId: item.productId,
              ...(item.variantId ? { variantId: item.variantId } : {}),
              quantity: item.quantity,
            },
          ],
          idempotencyKey,
        });
        if (offlineRes.ok && offlineRes.order) {
          setConfirmedOrder({
            id: offlineRes.order.id,
            totalCents: offlineRes.order.totalCents,
            currency: offlineRes.order.currency,
            storeName: item.storeName,
            paymentMethod,
            paymentReference: offlineRes.order.paymentReference,
            couponCode: appliedCoupon?.code,
            fullOrder: enrichOrderWithStore(
              offlineRes.order,
              detail.store,
              detail.businessProfile
            ),
          });
          setCodConfirmed(false);
          setAppliedCoupon(null);
          setCouponInput('');
          setCouponError(null);
          checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
          return;
        }
        if (!shouldFallbackToLegacyFirestoreStore(detail.store, offlineRes.error)) {
          throw new Error(offlineRes.error || 'Unable to submit order to storefront. Please retry shortly.');
        }
      }

      if (!isFirebaseBacked) {
        const now = Date.now();
        const localOrder: MarketplaceOrder = {
          id: `ord_local_${now.toString(36)}`,
          buyerUid: currentProfile.uid,
          buyerName: currentProfile.displayName || shippingName,
          buyerEmail: accountEmail || '',
          buyerPhone: shippingPhone,
          storeId: detail.store.id,
          storeName: item.storeName,
          storeLegalName: detail.store.legalName,
          storeAddress: detail.store.address || detail.store.location,
          storeEmail: detail.store.email,
          storePhone: detail.store.phone,
          storeTaxId: detail.store.taxId,
          storeLogoUrl: detail.businessProfile?.logoUrl || detail.store.logoUrl,
          storeOwnerUid:
            detail.businessProfile?.ownerUid || detail.store.ownerUid || detail.product.ownerUid || currentProfile.uid,
          storeBusinessProfileId: detail.businessProfile?.id || detail.store.businessProfileId,
          items: [
            {
              productId: item.productId,
              title: item.title,
              priceCents: item.priceCents,
              quantity: item.quantity,
              imageUrl: item.imageUrl,
              sku: item.sku,
              planPeriod: item.planPeriod,
            },
          ],
          subtotalCents,
          shippingCents,
          totalCents,
          currency: detail.product.currency,
          paymentMethod,
          paymentStatus: 'pending',
          status: 'PENDING',
          shippingName,
          shippingPhone,
          shippingAddress,
          shippingCity,
          shippingCountry: countryName,
          shippingCountryCode: countryCode,
          shippingState,
          shippingPostalCode,
          note: orderNote,
          createdAtMs: now,
          updatedAtMs: now,
        };
        saveLocalPreviewOrder(currentProfile.uid, localOrder);
        setConfirmedOrder({
          id: localOrder.id,
          totalCents,
          currency: detail.product.currency,
          storeName: item.storeName,
          paymentMethod,
          fullOrder: localOrder,
        });
        setCodConfirmed(false);
        checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
        return;
      }

      const orderId = await createMarketplaceOrderRecord({
        orderId: idempotencyKey,
        buyerUid: currentProfile.uid,
        buyerName: currentProfile.displayName || shippingName,
        buyerEmail: accountEmail || '',
        storeId: detail.store.id,
        storeName: item.storeName,
        storeLegalName: detail.store.legalName,
        storeAddress: detail.store.address || detail.store.location,
        storeEmail: detail.store.email,
        storePhone: detail.store.phone,
        storeTaxId: detail.store.taxId,
        storeLogoUrl: detail.businessProfile?.logoUrl || detail.store.logoUrl,
        supportEmail: detail.store.supportEmail || detail.store.email,
        supportPhone: detail.store.supportPhone || detail.store.phone,
        refundPolicy: detail.store.refundPolicy,
        storeOwnerUid:
          detail.businessProfile?.ownerUid || detail.store.ownerUid || detail.product.ownerUid || currentProfile.uid,
        storeBusinessProfileId: detail.businessProfile?.id || detail.store.businessProfileId,
        items: [item],
        shippingCents,
        currency: detail.product.currency,
        paymentMethod,
        shippingName,
        shippingPhone,
        shippingAddress,
        shippingCity,
        shippingCountry: countryName,
        shippingCountryCode: countryCode,
        shippingState,
        shippingPostalCode,
        note: orderNote,
      });

      const createdFullOrder: MarketplaceOrder = {
        id: orderId,
        buyerUid: currentProfile.uid,
        buyerName: currentProfile.displayName || shippingName,
        buyerEmail: accountEmail || '',
        buyerPhone: shippingPhone,
        storeId: detail.store.id,
        storeName: item.storeName,
        storeLegalName: detail.store.legalName,
        storeAddress: detail.store.address || detail.store.location,
        storeEmail: detail.store.email,
        storePhone: detail.store.phone,
        storeTaxId: detail.store.taxId,
        storeLogoUrl: detail.businessProfile?.logoUrl || detail.store.logoUrl,
        supportEmail: detail.store.supportEmail || detail.store.email,
        supportPhone: detail.store.supportPhone || detail.store.phone,
        refundPolicy: detail.store.refundPolicy,
        storeOwnerUid:
          detail.businessProfile?.ownerUid || detail.store.ownerUid || detail.product.ownerUid || currentProfile.uid,
        storeBusinessProfileId: detail.businessProfile?.id || detail.store.businessProfileId,
        items: [
          {
            productId: item.productId,
            title: item.title,
            priceCents: item.priceCents,
            quantity: item.quantity,
            imageUrl: item.imageUrl,
            sku: item.sku,
            planPeriod: item.planPeriod,
          },
        ],
        subtotalCents,
        shippingCents,
        totalCents,
        currency: detail.product.currency,
        paymentMethod,
        paymentStatus: 'pending',
        status: 'PENDING',
        shippingName,
        shippingPhone,
        shippingAddress,
        shippingCity,
        shippingCountry: countryName,
        shippingCountryCode: countryCode,
        shippingState,
        shippingPostalCode,
        note: orderNote,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };

      setConfirmedOrder({
        id: orderId,
        totalCents,
        currency: detail.product.currency,
        storeName: item.storeName,
        paymentMethod,
        fullOrder: createdFullOrder,
      });
      checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to complete order right now.');
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-white dark:bg-slate-950">
        <div className="sticky top-0 z-20 looma-safe-top border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Marketplace"
              className="min-h-[40px] min-w-[40px] -ml-2 rounded-full inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
        </div>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 md:grid-cols-2 gap-6 animate-pulse">
          <div className="aspect-square rounded-2xl bg-slate-100 dark:bg-slate-800" />
          <div className="space-y-4">
            <div className="h-7 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-6 w-32 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-24 w-full rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="w-full min-h-screen bg-white dark:bg-slate-950 looma-safe-top">
        <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
          <Package className="w-10 h-10 mx-auto text-slate-400" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Product unavailable
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              This listing may have been unpublished, sold out, or removed by the storefront.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[42px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to Marketplace
          </button>
        </div>
      </div>
    );
  }

  const { product, variants, store, businessProfile } = detail;
  const businessDisplayName = businessProfile?.displayName || store.name || product.storeName;
  const businessSlug = businessProfile?.slug || store.slug || product.storeSlug;
  const businessLogo = businessProfile?.logoUrl || store.logoUrl || '';
  const isVerifiedSeller = Boolean(businessProfile?.verified || store.verified);
  const sellerOwnerUid =
    businessProfile?.ownerUid || store.ownerUid || product.ownerUid;
  const isOwnListing = Boolean(isAuthorized && sellerOwnerUid && sellerOwnerUid === currentProfile.uid);

  const subtotalCents = effectivePriceCents * quantity;
  const shippingCents = calculateMarketplaceShippingCents(
    subtotalCents,
    product.currency,
    shippingCountry
  );
  const couponDiscountCents = computeMarketplaceCouponDiscountCents(
    subtotalCents,
    appliedCoupon
  );
  const totalCents = computeMarketplaceCheckoutTotalCents(
    subtotalCents,
    shippingCents,
    couponDiscountCents
  );

  const variantLabel = selectedVariant
    ? [selectedVariant.size, selectedVariant.color].filter(Boolean).join(' / ')
    : undefined;

  const checkoutItem: CartItem = {
    productId: product.id,
    variantId: selectedVariant?.id,
    variantLabel,
    storeId: store.id,
    storeName: businessDisplayName,
    title: variantLabel ? `${product.title} (${variantLabel})` : product.title,
    priceCents: effectivePriceCents,
    currency: product.currency,
    imageUrl: gallery[0] || product.imageUrl,
    quantity,
    maxStock: availableStock,
  };

  if (checkoutOpen) {
    return (
      <>
        <MarketplaceCheckoutView
          storeName={businessDisplayName}
          storeLogoUrl={businessLogo}
          storeVerified={isVerifiedSeller}
          bagItems={[checkoutItem]}
          bagCurrency={product.currency}
          bagSubtotalCents={subtotalCents}
          shippingCents={shippingCents}
          couponDiscountCents={couponDiscountCents}
          bagTotalCents={totalCents}
          shippingName={shippingName}
          onShippingNameChange={(val) => {
            shippingNameTouchedRef.current = true;
            setShippingName(val);
          }}
          customerEmail={checkoutEmail}
          onCustomerEmailChange={(value) => {
            checkoutEmailTouchedRef.current = true;
            setCheckoutEmail(value);
          }}
          shippingPhone={shippingPhone}
          onShippingPhoneChange={(val) => {
            shippingPhoneTouchedRef.current = true;
            setShippingPhone(val);
          }}
          shippingAddress={shippingAddress}
          onShippingAddressChange={setShippingAddress}
          shippingCity={shippingCity}
          onShippingCityChange={(val) => {
            shippingCityTouchedRef.current = true;
            setShippingCity(val);
          }}
          shippingCountry={shippingCountry}
          onShippingCountryChange={(val) => {
            shippingCountryTouchedRef.current = true;
            setShippingCountry(val);
          }}
          shippingState={shippingState}
          onShippingStateChange={setShippingState}
          shippingPostalCode={shippingPostalCode}
          onShippingPostalCodeChange={setShippingPostalCode}
          orderNote={orderNote}
          onOrderNoteChange={setOrderNote}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={(nextMethod) => {
            checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
            setPaymentMethod(nextMethod);
          }}
          checkoutConfig={checkoutConfig}
          checkoutConfigLoading={checkoutConfigLoading}
          checkoutConfigError={checkoutConfigError}
          onRetryCheckoutConfig={() => setCheckoutConfigReloadSeq((n) => n + 1)}
          selectedProvider={selectedProvider}
          onSelectedProviderChange={(nextProvider) => {
            checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
            setSelectedProvider(nextProvider);
          }}
          upstreamConfigured={Boolean(isFirebaseBacked && proxyStatus?.upstreamConfigured)}
          couponInput={couponInput}
          onCouponInputChange={(val) => {
            setCouponInput(val);
            if (couponError) setCouponError(null);
          }}
          appliedCoupon={appliedCoupon}
          couponValidating={couponValidating}
          couponError={couponError}
          onApplyCoupon={handleApplyCoupon}
          onRemoveCoupon={handleRemoveCoupon}
          onUpdateQuantity={(_productId, delta) => {
            checkoutAttemptKeyRef.current = createCheckoutAttemptKey('ord');
            setQuantity((q) => Math.max(1, Math.min(Math.max(1, availableStock), q + delta)));
          }}
          submittingOrder={submitting}
          checkoutError={checkoutError}
          confirmedOrder={confirmedOrder}
          codConfirmed={codConfirmed}
          onCodConfirmedChange={setCodConfirmed}
          onOpenReceipt={
            confirmedOrder?.fullOrder
              ? () => setReceiptOrder(confirmedOrder.fullOrder || null)
              : undefined
          }
          onSubmitOrder={handleSubmitOrder}
          onBack={() => {
            setCheckoutOpen(false);
            setConfirmedOrder(null);
          }}
          onViewOrders={onViewOrders}
          onContinueShopping={onBack}
          accountEmail={accountEmail}
          backLabel="Back to Product"
        />
        <OrderReceiptModal
          order={receiptOrder}
          store={detail?.store || null}
          onClose={() => setReceiptOrder(null)}
        />
      </>
    );
  }

  const resolvedMapLocation = isMeaningfulMarketplaceLocation(product.location)
    ? product.location!.trim()
    : isMeaningfulMarketplaceLocation(detail?.store?.location)
      ? detail.store.location!.trim()
      : '';
  const productBagQty = getProductBagQuantity(bagItems, product.id);
  const inBag = productBagQty > 0;

  return (
    <div
      data-testid="product-detail-page"
      className="w-full min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {/* Single Sticky Header */}
      <header className="sticky top-0 z-20 looma-safe-top border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Marketplace"
            className="min-h-[40px] min-w-[40px] -ml-1 rounded-full inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <h1 className="flex-1 min-w-0 font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate text-center sm:text-left">
            {product.title}
          </h1>

          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label={shareCopied ? 'Link copied' : 'Share listing'}
            className="min-h-[40px] min-w-[40px] -mr-1 rounded-full inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            {shareCopied ? (
              <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Share2 className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Flat Open Product Body */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-[calc(6.5rem+var(--looma-safe-bottom,0px))]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Gallery */}
          <div className="lg:col-span-6 space-y-3">
            <div className="relative aspect-[4/3] sm:aspect-square rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900">
              {gallery[activeImageIndex] ? (
                <img
                  src={gallery[activeImageIndex]}
                  alt={product.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  <ShoppingBag className="w-12 h-12" aria-hidden="true" />
                </div>
              )}
              {availableStock <= 0 && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <span className="text-sm font-semibold text-white tracking-wide">
                    Out of stock
                  </span>
                </div>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}_${idx}`}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    aria-label={`View image ${idx + 1}`}
                    className={`aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                      activeImageIndex === idx
                        ? 'border-blue-600 ring-2 ring-blue-500/20'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.title} view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info Column */}
          <div className="lg:col-span-6 space-y-5">
            {/* Title, Meta & Price */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                  {product.category}
                </span>
                {product.condition && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{product.condition}</span>
                  </>
                )}
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                {product.title}
              </h2>

              <div className="flex items-baseline gap-2.5 tabular-nums pt-0.5">
                <span className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {formatCurrencyCents(effectivePriceCents, product.currency)}
                </span>
                {typeof product.compareAtPriceCents === 'number' &&
                  product.compareAtPriceCents > effectivePriceCents && (
                    <span className="text-sm text-slate-400 line-through">
                      {formatCurrencyCents(product.compareAtPriceCents, product.currency)}
                    </span>
                  )}
                <span
                  className={`ml-auto text-xs font-semibold ${
                    availableStock > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {availableStock > 0 ? `${availableStock} in stock` : 'Sold out'}
                </span>
              </div>
            </div>

            {/* Seller Row: Avatar, Name, @handle, and compact Message icon button */}
            <div className="flex items-center justify-between gap-3 py-3 border-y border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onOpenBusinessProfile(businessSlug)}
                className="flex items-center gap-2.5 text-left min-w-0 flex-1 group cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                  {businessLogo && !storeLogoFailed ? (
                    <img
                      src={businessLogo}
                      alt={businessDisplayName}
                      referrerPolicy="no-referrer"
                      onError={() => setStoreLogoFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Store className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 inline-flex items-center gap-1 max-w-full">
                    <span className="truncate">{businessDisplayName}</span>
                    {isVerifiedSeller && <VerifiedBadge size={14} />}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    @{businessSlug}
                  </p>
                </div>
              </button>

              {!isOwnListing && (
                <button
                  type="button"
                  onClick={handleMessageBusiness}
                  aria-label="Message store"
                  data-testid="pdp-message-store-icon-btn"
                  className="min-h-[40px] min-w-[40px] rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Variants Selector — hidden when 0 or 1 option */}
            {variants.length > 1 && (
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Select option
                </label>
                <div className="flex flex-wrap gap-2">
                  {variants.map((variant) => {
                    const label =
                      [variant.size, variant.color].filter(Boolean).join(' · ') ||
                      variant.sku ||
                      'Standard';
                    const active = selectedVariant?.id === variant.id;
                    const soldOut = variant.stock <= 0;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={soldOut}
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          active
                            ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {label}
                        {soldOut ? ' (Out)' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity Stepper */}
            {availableStock > 0 && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Quantity
                </span>
                <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="w-10 h-10 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <span className="w-9 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(availableStock, q + 1))}
                    disabled={quantity >= availableStock}
                    aria-label="Increase quantity"
                    className="w-10 h-10 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {inBag && (
              <div
                data-testid="pdp-in-bag-indicator"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-300 font-semibold"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {bagNotice || `${productBagQty} ${productBagQty === 1 ? 'item' : 'items'} in your bag`}
                </span>
              </div>
            )}

            {/* Description */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Description
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {product.description || 'Verified listing from an active Looma storefront.'}
              </p>
            </div>

            {/* Single Meaningful Location Row with Maps Link */}
            {resolvedMapLocation && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{resolvedMapLocation}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowStoreMap((prev) => !prev)}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {showStoreMap ? 'Hide map' : 'View on Google Maps'}
                  </button>
                </div>
                {showStoreMap && (
                  <LoomaMapsProvider>
                    <ProductStoreLocationMap
                      storeName={businessDisplayName}
                      locationText={resolvedMapLocation}
                    />
                  </LoomaMapsProvider>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Bottom Action Bar (above gesture bar) */}
      <div
        data-testid="pdp-sticky-bottom-bar"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md looma-safe-footer-bar"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <div className="min-w-0 shrink-0 tabular-nums">
            <p className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white leading-tight">
              {formatCurrencyCents(effectivePriceCents * quantity, product.currency)}
            </p>
            {quantity > 1 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {quantity} × {formatCurrencyCents(effectivePriceCents, product.currency)}
              </p>
            )}
          </div>

          <div className="flex-1 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={availableStock <= 0}
              onClick={handleAddToBag}
              data-testid="pdp-add-to-bag-button"
              className="min-h-[44px] px-3.5 sm:px-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              {inBag ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>In Bag ({productBagQty})</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Add to Bag</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={availableStock <= 0}
              onClick={handleOpenCheckout}
              data-testid="pdp-buy-now-button"
              className="min-h-[44px] px-4 sm:px-6 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center cursor-pointer transition-colors whitespace-nowrap"
            >
              {availableStock <= 0 ? 'Sold out' : isAuthorized ? 'Buy Now' : 'Sign in to Buy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
