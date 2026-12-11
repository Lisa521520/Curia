import { FileText, X } from 'lucide-react-native'
import { Pressable, Text, View, StyleSheet } from 'react-native'
import { radius, space, type, useTheme } from '../theme'
import { t } from '../i18n'
import { fileSizeLabel } from '../uploaded-files'

export function FileAttachment({ name, size, onRemove }: { name: string; size: number; onRemove?: () => void }) {
  const theme = useTheme()
  return (
    <View style={[styles.file, { backgroundColor: theme.raised }]}>
      <FileText size={20} color={theme.textMuted} />
      <View style={styles.label}>
        <Text numberOfLines={1} style={[type.secondary, { color: theme.text }]}>{name}</Text>
        {size >= 0 ? <Text style={[type.micro, { color: theme.textMuted }]}>{fileSizeLabel(size)}</Text> : null}
      </View>
      {onRemove ? <Pressable accessibilityRole="button" accessibilityLabel={t('removeFile')} hitSlop={8} onPress={onRemove}>
        <X size={16} color={theme.textMuted} />
      </Pressable> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  file: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.md, maxWidth: '100%' },
  label: { flexShrink: 1, minWidth: 0 }
})
