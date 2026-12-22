import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { ActionSheet } from '@/components/ui/action-sheet';
import { AppText } from '@/components/ui/app-text';
import {
  EmptyState,
  FloatingAction,
  icon,
  ICONS,
  IconButton,
  ListSurface,
  RowIcon,
  Section,
  transactionIcon,
} from '@/components/ui/finance';
import { FormInput, FormLabel, FormModal } from '@/components/ui/form-modal';
import { SearchField } from '@/components/ui/search-field';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { useFeedback } from '@/contexts/feedback-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useTransactions } from '@/contexts/transactions-context';
import { createCategory, deleteCategory, getCategories, updateCategory, type Category } from '@/services/categories-api';
import { buildCategoryUsage, groupCategoriesByUsage } from '@/utils/category-usage';
import { emptyCategoryForm, validateCategoryForm, type CategoryFormValues } from '@/utils/categories';

const UNUSED_ICON = icon('tag', 'sell');

function errorMessage(cause: unknown, fallback: string) {
  return cause instanceof Error ? cause.message : fallback;
}

/** Categorias no celular: busca e listas separadas pelo tipo das transações que as usam. */
export function CategoriesMobileView() {
  const router = useRouter();
  const { showToast } = useFeedback();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { transactions } = useTransactions();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [menuCategory, setMenuCategory] = useState<Category | null>(null);
  // Uma alteração por vez: evita duplo toque enquanto a API responde.
  const mutationInProgress = useRef(false);

  const [form, setForm] = useState<{ editingId: string | null; values: CategoryFormValues } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleting, setDeleting] = useState<Category | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const loadCategories = useCallback(async () => {
    setLoadError('');
    try {
      setCategories(await getCategories());
    } catch (cause) {
      setLoadError(errorMessage(cause, 'Não foi possível carregar as categorias.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadCategories();
    }, [loadCategories]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await loadCategories();
    setRefreshing(false);
  };

  // O backend não guarda tipo de categoria: o agrupamento vem das transações que a usam.
  const usage = useMemo(() => buildCategoryUsage(transactions), [transactions]);
  const groups = useMemo(() => {
    const search = query.trim().toLocaleLowerCase('pt-BR');
    const visible = categories
      .filter((category) => category.name.toLocaleLowerCase('pt-BR').includes(search))
      .sort((first, second) => first.name.localeCompare(second.name, 'pt-BR'));
    return groupCategoriesByUsage(visible, usage);
  }, [categories, query, usage]);
  const unusedTotal = categories.filter((category) => !usage.has(category.id)).length;

  const busy = saving || deleteBusy;

  const openCreate = () => {
    setFormError('');
    setForm({ editingId: null, values: emptyCategoryForm });
  };

  const openEdit = (category: Category) => {
    setMenuCategory(null);
    setFormError('');
    setForm({ editingId: category.id, values: { name: category.name } });
  };

  async function saveCategory() {
    if (!form || mutationInProgress.current) return;
    const validationError = validateCategoryForm(form.values, { categories, editingCategoryId: form.editingId });
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const name = form.values.name.trim();
    const isEditing = form.editingId !== null;
    mutationInProgress.current = true;
    setSaving(true);
    setFormError('');
    try {
      if (form.editingId) {
        await updateCategory(form.editingId, { name });
      } else {
        await createCategory({ name });
      }
      setForm(null);
      setQuery('');
      await loadCategories();
      showToast({
        variant: 'success',
        title: isEditing ? 'Categoria atualizada' : 'Categoria criada',
        message: isEditing ? 'As alterações foram salvas.' : 'A categoria já está disponível para uso.',
      });
    } catch (cause) {
      setFormError(errorMessage(cause, 'Não foi possível salvar a categoria.'));
    } finally {
      mutationInProgress.current = false;
      setSaving(false);
    }
  }

  const askDelete = (category: Category) => {
    setMenuCategory(null);
    if (busy) return;
    setDeleteError('');
    setDeleting(category);
  };

  async function confirmDelete() {
    if (!deleting || mutationInProgress.current) return;
    mutationInProgress.current = true;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteCategory(deleting.id);
      setDeleting(null);
      await loadCategories();
      showToast({ variant: 'success', title: 'Categoria excluída', message: 'A categoria foi removida.' });
    } catch (cause) {
      setDeleteError(errorMessage(cause, 'Não foi possível excluir a categoria. Tente novamente.'));
    } finally {
      mutationInProgress.current = false;
      setDeleteBusy(false);
    }
  }

  const renderList = (items: Category[], iconFor: (category: Category) => ReturnType<typeof icon>, detailFor: (category: Category) => string) => (
    <ListSurface>
      {items.map((category, index) => (
        <View key={category.id} style={[styles.row, index > 0 && styles.rowBorder]}>
          <View style={styles.rowMain}>
            <RowIcon name={iconFor(category)} />
            <View style={styles.rowText}>
              <AppText variant="bodyMedium" numberOfLines={1}>{category.name}</AppText>
              <AppText variant="label" tone="secondary" numberOfLines={1}>{detailFor(category)}</AppText>
            </View>
          </View>
          <IconButton
            name={ICONS.more}
            label={`Ações de ${category.name}`}
            onPress={() => setMenuCategory(category)}
            disabled={busy}
          />
        </View>
      ))}
    </ListSurface>
  );

  const searching = query.trim().length > 0;
  const nothingFound = groups.income.length + groups.expense.length + groups.unused.length === 0;

  let content;
  if (loading && categories.length === 0) {
    content = (
      <View style={styles.status}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary">Carregando categorias</AppText>
      </View>
    );
  } else if (loadError) {
    content = (
      <EmptyState
        title="Não foi possível carregar as categorias"
        text={loadError}
        action={
          <Pressable accessibilityRole="button" onPress={() => void loadCategories()} style={styles.link}>
            <AppText variant="labelStrong" tone="primary">Tentar de novo</AppText>
          </Pressable>
        }
      />
    );
  } else if (nothingFound) {
    content = (
      <EmptyState
        title={searching ? 'Nada encontrado' : 'Nenhuma categoria cadastrada'}
        text={searching ? 'Tente buscar por outro nome.' : 'Use Nova categoria para organizar suas receitas e despesas.'}
      />
    );
  } else {
    content = (
      <>
        {groups.expense.length > 0 ? (
          <Section title="Despesas" aside={<AppText variant="label" tone="secondary" numeric>{groups.expense.length}</AppText>}>
            {renderList(
              groups.expense,
              (category) => transactionIcon('EXPENSE', category.name),
              (category) => (usage.get(category.id)?.income ? 'Também usada em receitas' : 'Usada em despesas'),
            )}
          </Section>
        ) : null}
        {groups.income.length > 0 ? (
          <Section title="Receitas" aside={<AppText variant="label" tone="secondary" numeric>{groups.income.length}</AppText>}>
            {renderList(
              groups.income,
              () => ICONS.income,
              (category) => (usage.get(category.id)?.expense ? 'Também usada em despesas' : 'Usada em receitas'),
            )}
          </Section>
        ) : null}
        {groups.unused.length > 0 ? (
          <Section title="Sem movimentações" aside={<AppText variant="label" tone="secondary" numeric>{groups.unused.length}</AppText>}>
            {renderList(groups.unused, () => UNUSED_ICON, () => 'Ainda não usada')}
          </Section>
        ) : null}
      </>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      >
        <View style={styles.top}>
          <IconButton
            name={ICONS.previous}
            label="Voltar"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </View>
        <AppText variant="title" accessibilityRole="header">Categorias</AppText>
        <AppText tone="secondary" numeric style={styles.summary}>
          {categories.length} {categories.length === 1 ? 'categoria' : 'categorias'}
          {unusedTotal > 0 ? `, ${unusedTotal} sem movimentações` : ''}
        </AppText>

        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Buscar pelo nome da categoria"
          label="Buscar categorias"
          style={styles.search}
        />

        {content}
      </ScrollView>

      <FloatingAction label="Nova categoria" onPress={openCreate} />

      <ActionSheet
        title={menuCategory?.name ?? null}
        onClose={() => setMenuCategory(null)}
        actions={
          menuCategory
            ? [
                { label: 'Editar', onPress: () => openEdit(menuCategory) },
                { label: 'Excluir', danger: true, onPress: () => askDelete(menuCategory) },
              ]
            : []
        }
      />

      <FormModal
        visible={form !== null}
        title={form?.editingId ? 'Editar categoria' : 'Nova categoria'}
        error={formError}
        saving={saving}
        submitLabel={form?.editingId ? 'Salvar alterações' : 'Criar categoria'}
        submitIcon={form?.editingId ? icon('checkmark', 'check') : ICONS.add}
        onSubmit={() => void saveCategory()}
        onClose={() => setForm(null)}
      >
        <FormLabel>Nome</FormLabel>
        <FormInput
          accessibilityLabel="Nome da categoria"
          value={form?.values.name ?? ''}
          onChangeText={(name) => {
            setForm((current) => current && { ...current, values: { name } });
            setFormError('');
          }}
          placeholder="Ex.: Alimentação"
          autoCapitalize="sentences"
          maxLength={80}
          returnKeyType="done"
          onSubmitEditing={() => void saveCategory()}
          editable={!saving}
          autoFocus
        />
      </FormModal>

      <ConfirmDialog
        visible={deleting !== null}
        title="Excluir categoria?"
        message={deleting ? `"${deleting.name}" será removida. Essa ação não pode ser desfeita.` : ''}
        confirmLabel="Excluir"
        tone="danger"
        loading={deleteBusy}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (!deleteBusy) setDeleting(null);
        }}
      />
    </SafeAreaView>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.mobilePadding, paddingBottom: 120 },
    top: { flexDirection: 'row', marginLeft: -space.sm, marginBottom: space.sm },
    summary: { marginTop: space.xs },
    search: { marginTop: space.xl, marginBottom: space.xxl },
    row: { flexDirection: 'row', alignItems: 'center', paddingRight: space.sm },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowMain: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 60,
      paddingVertical: space.md,
      paddingLeft: space.lg,
      paddingRight: space.xs,
    },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
    link: { marginTop: space.sm, alignSelf: 'flex-start' },
  });
}
