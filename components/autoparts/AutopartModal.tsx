"use client";

import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import SearchSelect from "@/components/general/SearchSelect";
import { X } from "lucide-react";
import { AutopartWithStock, AutopartFormData } from "@/app/types/autoparts";
import {
  Auto,
  Brands,
  Categories,
  EngineVolume,
  FuelType,
  TextForAuthopartsSearch,
  Warehouses,
} from "@prisma/client";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import clsx from "clsx";

interface AutopartModalRef {
  handleSubmit: () => Promise<void>;
}

interface AutopartModalProps {
  part?: AutopartWithStock | null;
  isNew?: boolean;
  onClose: () => void;
  onSubmit?: (formData: AutopartFormData) => Promise<void>;
  submitting?: boolean;
}

export const AutopartModal = forwardRef<AutopartModalRef, AutopartModalProps>(
  ({ part, onSubmit }, ref) => {
  const [article, setArticle] = useState(part?.article ?? "");
  const [description, setDescription] = useState(part?.description ?? "");
  // Короткое описание: включается галочкой, в поле по умолчанию подставляется
  // полное описание — админ удаляет лишнее
  const [useShortDescription, setUseShortDescription] = useState<boolean>(
    Boolean(part?.shortDescription)
  );
  const [shortDescription, setShortDescription] = useState<string>(
    part?.shortDescription ?? ""
  );
  const [maxNumberShown, setMaxNumberShown] = useState<string>(
    part?.maxNumberShown?.toString() ?? "5"
  );
  // Переключатель показывает обратное значение поля invisible: по умолчанию деталь видна
  const [visibleToClients, setVisibleToClients] = useState<boolean>(
    !(part?.invisible ?? false)
  );
  const [yearFrom, setYearFrom] = useState<string>(
    part?.year_from?.toString() ?? ""
  );
  const [yearTo, setYearTo] = useState<string>(
    part?.year_to?.toString() ?? ""
  );
  const [brandId, setBrandId] = useState<string>(
    part?.brand?.id.toString() ?? ""
  );
  const [categoryId, setCategoryId] = useState<string>(
    part?.category?.id.toString() ?? ""
  );
  const [selectedAutos, setSelectedAutos] = useState<Auto[]>(part?.autos ?? []);
  const [selectedEngineVolumes, setSelectedEngineVolumes] = useState<EngineVolume[]>(part?.engineVolumes ?? []);
  const [textForSearchId, setTextForSearchId] = useState<string>(
    part?.textForSearch?.id.toString() ?? ""
  );
  const [fuelTypeId, setFuelTypeId] = useState<string>(
    part?.fuelType?.id.toString() ?? ""
  );
  const [brands, setBrands] = useState<Brands[]>([]);
  const [categories, setCategories] = useState<Categories[]>([]);
  const [autos, setAutos] = useState<Auto[]>([]);
  const [engineVolumes, setEngineVolumes] = useState<EngineVolume[]>([]);
  const [textsForSearch, setTextsForSearch] = useState<
    TextForAuthopartsSearch[]
  >([]);
  const [fuelTypes, setFuelTypes] = useState<FuelType[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouses[]>([]);
  const [stockByWarehouse, setStockByWarehouse] = useState<
    Record<string, number>
  >({});
  const [loading, setLoading] = useState(true);

  const [analogues, setAnalogues] = useState<AutopartWithStock[]>([]);


  const [touched, setTouched] = useState({
    article: false,
    description: false,
    brandId: false,
    categoryId: false,
    selectedAutos: false,
    selectedEngineVolumes: false,
    textForSearchId: false,
  });

  const articleRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    handleSubmit,
  }));

  // Загрузка данных при открытии модалки
  useEffect(() => {
    const load = async () => {
      const [
        brandsRes,
        categoriesRes,
        warehousesRes,
        autosRes,
        engineVolumesRes,
        textsForSearchRes,
        fuelTypesRes,
      ] = await Promise.all([
        fetch("/api/brands"),
        fetch("/api/categories"),
        fetch("/api/warehouses"),
        fetch("/api/autos"),
        fetch("/api/engine-volumes"),
        fetch("/api/texts-for-search"),
        fetch("/api/fuel-types"),
      ]);
      const [
        brandsData,
        categoriesData,
        warehousesData,
        autosData,
        engineVolumesData,
        textsForSearchData,
        fuelTypesData,
      ] = await Promise.all([
        brandsRes.json(),
        categoriesRes.json(),
        warehousesRes.json(),
        autosRes.json(),
        engineVolumesRes.json(),
        textsForSearchRes.json(),
        fuelTypesRes.json(),
      ]);
      setBrands(brandsData);
      setCategories(categoriesData);
      setWarehouses(warehousesData);
      setAutos(autosData);
      setEngineVolumes(engineVolumesData);
      setTextsForSearch(textsForSearchData);
      setFuelTypes(fuelTypesData);

      if (part) {
        const initialStock: Record<string, number> = {};
        part.warehouses.forEach((w) => {
          initialStock[w.warehouseId] = w.quantity;
        });
        warehousesData.forEach((w: Warehouses) => {
          if (!initialStock[w.id]) initialStock[w.id] = 0;
        });
        setStockByWarehouse(initialStock);

        // Загрузка аналогов для существующей запчасти
        const analoguesRes = await fetch(`/api/autoparts/${part.id}/analogues`);
        if (analoguesRes.ok) {
          const analoguesData = await analoguesRes.json();
          setAnalogues(analoguesData);
        }
      } else {
        setStockByWarehouse(
          Object.fromEntries(warehousesData.map((w: Warehouses) => [w.id, 0]))
        );
      }

      setLoading(false);
    };
    load();
    articleRef.current?.focus();
  }, [part]);

  // Поиск аналогов по артикулу/описанию (уже добавленные не показываем)
  const searchAnalogues = async (query: string) => {
    const res = await fetch(`/api/autoparts/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) return [];
    const data: AutopartWithStock[] = await res.json();
    return data
      .filter((p) => !analogues.some((a) => a.id === p.id))
      .map((p) => ({ value: p.id, label: `${p.article} - ${p.description}`, data: p }));
  };

  const getFormData = (): AutopartFormData => {
    const stock = Object.entries(stockByWarehouse)
      .filter(([, qty]) => qty > 0)
      .map(([warehouseId, quantity]) => ({
        warehouseId: Number(warehouseId),
        quantity,
      }));

    const analogueIds = analogues.map((a) => a.id);
    const autoIds = selectedAutos.map((a) => a.id);
    const engineVolumeIds = selectedEngineVolumes.map((ev) => ev.id);

    return {
      article,
      description,
      shortDescription:
        useShortDescription && shortDescription.trim()
          ? shortDescription.trim()
          : null,
      maxNumberShown: Number(maxNumberShown),
      invisible: !visibleToClients,
      brandId: Number(brandId),
      categoryId: Number(categoryId),
      autoIds,
      engineVolumeIds,
      yearFrom: yearFrom ? Number(yearFrom) : undefined,
      yearTo: yearTo ? Number(yearTo) : undefined,
      textForSearchId: textForSearchId ? Number(textForSearchId) : undefined,
      fuelTypeId: fuelTypeId ? Number(fuelTypeId) : undefined,
      stock,
      analogueIds,
    };
  };

  const validateForm = () => {
    setTouched({
      article: true,
      description: true,
      brandId: true,
      categoryId: true,
      selectedAutos: true,
      selectedEngineVolumes: true,
      textForSearchId: true,
    });

    if (!article || !description || !brandId || !categoryId) {
      toast.error("Пожалуйста, заполните обязательные поля: артикул, описание, бренд и категория");
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    const formData = getFormData();
    
    if (onSubmit) {
      await onSubmit(formData);
    }
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Артикул
          </label>
          <Input
            ref={articleRef}
            value={article}
            onChange={(e) => setArticle(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, article: true }))}
            className={clsx({ "border-red-500": touched.article && !article })}
          />
        </div>
        {touched.article && !article && (
          <p className="text-sm text-red-500 ml-[16.66%]">Поле обязательно</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Описание
          </label>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() =>
              setTouched((prev) => ({ ...prev, description: true }))
            }
            className={clsx({
              "border-red-500": touched.description && !description,
            })}
          />
        </div>
        {touched.description && !description && (
          <p className="text-sm text-red-500 ml-[16.66%]">Поле обязательно</p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="w-1/6" />
          <div className="flex items-center gap-2">
            <Checkbox
              id="autopart-use-short-description"
              checked={useShortDescription}
              onCheckedChange={(checked) => {
                const next = checked === true;
                setUseShortDescription(next);
                // При включении подставляем полное описание как заготовку
                if (next && !shortDescription.trim()) {
                  setShortDescription(description);
                }
              }}
            />
            <label
              htmlFor="autopart-use-short-description"
              className="text-sm font-medium cursor-pointer"
            >
              Добавить короткое описание
            </label>
          </div>
        </div>
        {useShortDescription && (
          <>
            <div className="flex items-start gap-2">
              <label
                htmlFor="autopart-short-description"
                className="w-1/6 text-sm font-medium text-right pt-2"
              >
                Короткое описание
              </label>
              <Textarea
                id="autopart-short-description"
                rows={2}
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="w-1/6" />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => setShortDescription(description)}
              >
                Подставить полное описание
              </Button>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Максимум на складе
          </label>
          <Input
            type="number"
            min={1}
            value={maxNumberShown}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setMaxNumberShown(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label
            htmlFor="autopart-visibility"
            className="w-1/6 text-sm font-medium text-right"
          >
            Видимость
          </label>
          <div className="flex items-center gap-2">
            <Switch
              id="autopart-visibility"
              checked={visibleToClients}
              onCheckedChange={setVisibleToClients}
            />
            <span className="text-sm text-muted-foreground">
              {visibleToClients
                ? "Показывать клиентам"
                : "Скрыта — видна только администратору"}
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Год с
          </label>
          <Input
            type="number"
            min={1900}
            max={2100}
            placeholder="Например: 2010"
            value={yearFrom}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setYearFrom(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Год до
          </label>
          <Input
            type="number"
            min={1900}
            max={2100}
            placeholder="Например: 2020"
            value={yearTo}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setYearTo(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor="autopart-brand" className="text-sm font-medium">Бренд</label>
        <SearchSelect
          id="autopart-brand"
          value={brandId}
          options={brands.map((b) => ({ value: b.id.toString(), label: b.name }))}
          onChange={(value) => {
            setBrandId(value);
            setTouched((prev) => ({ ...prev, brandId: true }));
          }}
          placeholder="Выберите бренд"
          searchPlaceholder="Поиск бренда..."
          emptyText="Бренд не найден"
          className={clsx(touched.brandId && !brandId && "border-red-500")}
        />
        {touched.brandId && !brandId && (
          <p className="text-sm text-red-500">Поле обязательно</p>
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="autopart-category" className="text-sm font-medium">Категория</label>
        <SearchSelect
          id="autopart-category"
          value={categoryId}
          options={categories.map((c) => ({ value: c.id.toString(), label: c.name }))}
          onChange={(value) => {
            setCategoryId(value);
            setTouched((prev) => ({ ...prev, categoryId: true }));
          }}
          placeholder="Выберите категорию"
          searchPlaceholder="Поиск категории..."
          emptyText="Категория не найдена"
          className={clsx(touched.categoryId && !categoryId && "border-red-500")}
        />
        {touched.categoryId && !categoryId && (
          <p className="text-sm text-red-500">Поле обязательно</p>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor="autopart-autos" className="text-sm font-medium">Авто</label>
        {loading ? (
          <Skeleton className="h-9 w-full rounded-md" />
        ) : (
          <>
            <SearchSelect
              id="autopart-autos"
              value={selectedAutos.map((a) => a.id.toString())}
              options={autos.map((a) => ({ value: a.id.toString(), label: a.name, data: a }))}
              onChange={(_, option) => {
                const auto = option?.data;
                if (!auto) return;
                setSelectedAutos((prev) =>
                  prev.some((x) => x.id === auto.id)
                    ? prev.filter((x) => x.id !== auto.id)
                    : [...prev, auto]
                );
                setTouched((prev) => ({ ...prev, selectedAutos: true }));
              }}
              placeholder="Выберите авто"
              searchPlaceholder="Поиск авто..."
              emptyText="Авто не найдено"
            />
            {selectedAutos.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {selectedAutos.map((auto) => (
                  <span
                    key={auto.id}
                    className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                    onClick={() =>
                      setSelectedAutos((prev) => prev.filter((a) => a.id !== auto.id))
                    }
                  >
                    {auto.name}
                    <X className="w-3 h-3" />
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor="autopart-engine-volumes" className="text-sm font-medium">Объем двигателя</label>
        {loading ? (
          <Skeleton className="h-9 w-full rounded-md" />
        ) : (
          <>
            <SearchSelect
              id="autopart-engine-volumes"
              value={selectedEngineVolumes.map((ev) => ev.id.toString())}
              options={engineVolumes.map((ev) => ({ value: ev.id.toString(), label: ev.name, data: ev }))}
              onChange={(_, option) => {
                const volume = option?.data;
                if (!volume) return;
                setSelectedEngineVolumes((prev) =>
                  prev.some((x) => x.id === volume.id)
                    ? prev.filter((x) => x.id !== volume.id)
                    : [...prev, volume]
                );
                setTouched((prev) => ({ ...prev, selectedEngineVolumes: true }));
              }}
              placeholder="Выберите объем"
              searchPlaceholder="Поиск объема двигателя..."
              emptyText="Объем двигателя не найден"
            />
            {selectedEngineVolumes.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {selectedEngineVolumes.map((ev) => (
                  <span
                    key={ev.id}
                    className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                    onClick={() =>
                      setSelectedEngineVolumes((prev) => prev.filter((e) => e.id !== ev.id))
                    }
                  >
                    {ev.name}
                    <X className="w-3 h-3" />
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor="autopart-text-for-search" className="text-sm font-medium">Текст для поиска</label>
        <SearchSelect
          id="autopart-text-for-search"
          value={textForSearchId}
          options={textsForSearch.map((t) => ({ value: t.id.toString(), label: t.text }))}
          onChange={(value) => {
            setTextForSearchId(value);
            setTouched((prev) => ({ ...prev, textForSearchId: true }));
          }}
          clearLabel="Не выбрано"
          placeholder="Выберите текст"
          searchPlaceholder="Поиск текста..."
          className="h-auto min-h-20 whitespace-normal [&>span:first-child]:whitespace-normal"
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="autopart-fuel-type" className="text-sm font-medium">Вид топлива</label>
        <SearchSelect
          id="autopart-fuel-type"
          value={fuelTypeId}
          options={fuelTypes.map((ft) => ({ value: ft.id.toString(), label: ft.name }))}
          onChange={setFuelTypeId}
          clearLabel="Не выбрано"
          placeholder="Выберите вид топлива"
          searchPlaceholder="Поиск вида топлива..."
          emptyText="Вид топлива не найден"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-md" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 mt-4">
          <h4 className="text-sm font-medium">Наличие на базах</h4>
          {warehouses.map((wh) => (
            <div key={wh.id} className="flex items-center gap-2">
              <label className="w-1/6 text-sm text-right">{wh.name}</label>
              <Input
                type="number"
                min={0}
                value={
                  stockByWarehouse[wh.id] === undefined
                    ? ""
                    : stockByWarehouse[wh.id] === 0
                    ? ""
                    : stockByWarehouse[wh.id]
                }
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const value = e.target.value;
                  setStockByWarehouse((prev) => ({
                    ...prev,
                    [wh.id]: value === "" ? "" : Number(value),
                  }));
                }}
              />
            </div>
          ))}
        </div>
      )}
      <div className="mt-6">
        <h4 className="text-sm font-medium mb-2">Аналоги</h4>

        {loading ? (
          <div className="space-y-2 mb-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-md" />
            ))}
          </div>
        ) : analogues.length > 0 ? (
          <ul className="space-y-1 mb-3">
            {analogues.map((a) => (
              <li
                key={a.id}
                className="flex justify-between items-center border p-2 rounded"
              >
                <span>
                  {a.article} - {a.description}
                </span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    setAnalogues((prev) => prev.filter((p) => p.id !== a.id))
                  }
                >
                  Удалить
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground mb-3">
            Аналогов пока нет
          </p>
        )}

        <SearchSelect<AutopartWithStock>
          value=""
          loadOptions={searchAnalogues}
          onChange={(_, option) => {
            const analogue = option?.data;
            if (analogue) setAnalogues((prev) => [...prev, analogue]);
          }}
          placeholder="Поиск аналога"
          searchPlaceholder="Артикул или описание..."
          emptyText="Аналоги не найдены"
        />
      </div>
    </div>
  );
});

AutopartModal.displayName = "AutopartModal";
